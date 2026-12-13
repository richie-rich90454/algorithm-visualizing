/**
 * dns-zone-parsing.ts – Parse a DNS master file (zone file).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A zone file is a line-oriented text format for DNS records. It supports
 * comments starting with `;`, logical lines continued inside parentheses,
 * directives such as `$ORIGIN` and `$TTL`, an implicit owner inherited from
 * the previous record, relative names, `@` for the origin, and the classic
 * `owner [ttl] [class] type rdata` record shape. This module reads those
 * pieces and produces a flat list of resource records.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n characters in the zone text
 *   Space: O(r) for r resource records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current logical line is drawn as character boxes.
 *   - The token being handled is YELLOW (comparing).
 *   - Tokens already handled are GREEN (visited).
 *   - Resolved records live in `meta`.
 *
 * ---------------------------------------------------------------------------
 * Notes
 * ---------------------------------------------------------------------------
 *   - Only the owner name and the name fields of SOA, NS, CNAME, PTR, and MX
 *     are expanded; other RDATA is preserved verbatim.
 *   - `$INCLUDE` is ignored rather than following another file.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type OffsetToken = { value: string; start: number; end: number };
type ResourceRecord = { owner: string; ttl: number; cls: string; type: string; data: string };
type LogicalLine = { text: string; indented: boolean };

const DEFAULT_ZONE = [
    "$ORIGIN example.com.",
    "$TTL 3600",
    "@   IN SOA ns1.example.com. admin.example.com. (",
    "        2024010101 ; serial",
    "        7200 3600 1209600 300 )",
    "www IN A 192.0.2.1",
    "mail 600 IN MX 10 mail.example.com.",
    "alias IN CNAME www",
].join("\n");

const NAME_TYPES = new Set(["NS", "CNAME", "PTR"]);

/** Remove a `;` comment, ignoring semicolons inside quoted strings. */
function stripComment(line: string): string {
    let quote = "";
    for (let i = 0; i < line.length; i += 1) {
        const ch = line[i]!;
        if (quote) {
            if (ch === quote) quote = "";
        } else if (ch === '"' || ch === "'") {
            quote = ch;
        } else if (ch === ";") {
            return line.slice(0, i);
        }
    }
    return line;
}

/** Join physical lines into logical lines, tracking parentheses and indentation. */
function logicalLines(zone: string): LogicalLine[] {
    const result: LogicalLine[] = [];
    let buffer = "";
    let depth = 0;
    let indented = false;
    let open = false;

    for (const raw of zone.split(/\r?\n/)) {
        const line = stripComment(raw);
        if (!open) {
            indented = /^\s/.test(line);
            buffer = "";
            open = true;
        }
        for (const ch of line) {
            if (ch === "(") depth += 1;
            else if (ch === ")") depth = Math.max(0, depth - 1);
        }
        buffer += ` ${line.replace(/[()]/g, " ")}`;
        if (depth === 0) {
            if (buffer.trim()) result.push({ text: buffer.trim(), indented });
            buffer = "";
            open = false;
        }
    }
    if (buffer.trim()) result.push({ text: buffer.trim(), indented });
    return result;
}

/** Split on whitespace, honoring quoted strings, and record source offsets. */
function offsetTokens(text: string): OffsetToken[] {
    const tokens: OffsetToken[] = [];
    let i = 0;
    while (i < text.length) {
        while (i < text.length && /\s/.test(text[i]!)) i += 1;
        if (i >= text.length) break;
        const start = i;
        let value = "";
        const quote = text[i] === '"' || text[i] === "'" ? text[i] : "";
        if (quote) {
            i += 1;
            while (i < text.length && text[i] !== quote) {
                value += text[i];
                i += 1;
            }
            if (i < text.length) i += 1;
        } else {
            while (i < text.length && !/\s/.test(text[i]!)) {
                value += text[i];
                i += 1;
            }
        }
        tokens.push({ value, start, end: i });
    }
    return tokens;
}

/** Parse a TTL such as `3600`, `1h`, or `2d`. */
function parseTtl(token: string): number | null {
    if (/^\d+$/.test(token)) return Number(token);
    const match = /^(\d+)([smhdw])$/i.exec(token);
    if (!match) return null;
    const factor: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 };
    return Number(match[1]) * (factor[match[2]!.toLowerCase()] ?? 1);
}

/** Expand `@` and relative names against the current origin. */
function resolveName(name: string, origin: string): string {
    if (!name) return origin;
    if (name === "@") return origin;
    if (name.endsWith(".")) return name;
    const base = origin.endsWith(".") ? origin : `${origin}.`;
    return `${name}.${base}`.replace(/\.\./g, ".");
}

function resolveData(type: string, parts: string[], origin: string): string {
    if (parts.length === 0) return "";
    if (NAME_TYPES.has(type)) return resolveName(parts[0]!, origin);
    if (type === "MX" && parts.length >= 2) {
        return `${parts[0]} ${resolveName(parts[1]!, origin)}`;
    }
    if (type === "SOA" && parts.length >= 2) {
        return `${resolveName(parts[0]!, origin)} ${resolveName(parts[1]!, origin)} ${parts.slice(2).join(" ")}`.trim();
    }
    return parts.join(" ");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { zone?: string } | null) ?? {};
    const zone =
        typeof task.zone === "string" && task.zone.trim().length > 0 ? task.zone : DEFAULT_ZONE;
    const lines = logicalLines(zone);

    const records: ResourceRecord[] = [];
    let origin = ".";
    let defaultTtl = 3600;
    let previousOwner = "@";
    let step = 0;

    const frame = (
        line: string,
        active: OffsetToken | null,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | string[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = makeCharacters(line).map((char) => {
            const index = Number(char.metadata["index"]);
            let state: EntityState = "idle";
            if (active && index >= active.start && index < active.end) state = "comparing";
            else if (active && index < active.start) state = "visited";
            return { ...char, state };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: {
                origin,
                defaultTtl,
                owners: records.map((record) => record.owner),
                types: records.map((record) => record.type),
                ttls: records.map((record) => record.ttl),
                data: records.map((record) => record.data),
                ...extra,
            },
        };
    };

    yield frame(
        'Start with the zone text, origin ".", and a default TTL.',
        null,
        'Start with the zone text, origin ".", and a default TTL.',
        0,
    );
    step += 1;

    for (const line of lines) {
        const tokens = offsetTokens(line.text);
        if (tokens.length === 0) continue;

        yield frame(
            line.text,
            tokens[0]!,
            `Join continuations and read logical line: ${line.text.slice(0, 50)}`,
            1,
            { tokens: tokens.map((token) => token.value) },
        );
        step += 1;

        yield frame(
            line.text,
            tokens[tokens.length - 1]!,
            `Split the line into ${tokens.length} tokens.`,
            2,
        );
        step += 1;

        const first = tokens[0]!.value;
        if (first.startsWith("$")) {
            if (first.toUpperCase() === "$ORIGIN") {
                origin = resolveName(tokens[1]?.value ?? ".", origin);
                yield frame(line.text, tokens[1] ?? tokens[0]!, `Set the origin to ${origin}.`, 3);
                step += 1;
            } else if (first.toUpperCase() === "$TTL") {
                defaultTtl = parseTtl(tokens[1]?.value ?? "") ?? defaultTtl;
                yield frame(
                    line.text,
                    tokens[1] ?? tokens[0]!,
                    `Set the default TTL to ${defaultTtl}.`,
                    3,
                );
                step += 1;
            } else {
                yield frame(line.text, tokens[0]!, `Ignore unsupported directive ${first}.`, 3);
                step += 1;
            }
            continue;
        }

        let cursor = 0;
        let owner = previousOwner;
        if (!line.indented) {
            owner = tokens[0]!.value;
            previousOwner = owner;
            cursor = 1;
        }
        yield frame(
            line.text,
            tokens[0]!,
            `Owner token is ${owner}${line.indented ? " (inherited)" : ""}.`,
            4,
        );
        step += 1;

        const ownerName = resolveName(owner, origin);
        yield frame(line.text, tokens[0]!, `Expand the owner to ${ownerName}.`, 5);
        step += 1;

        let ttl = defaultTtl;
        let ttlSet = false;
        let cls = "IN";
        let type = "";
        while (cursor < tokens.length) {
            const token = tokens[cursor]!;
            const parsed = parseTtl(token.value);
            if (!ttlSet && parsed !== null && !/^[A-Za-z]/.test(token.value)) {
                ttl = parsed;
                ttlSet = true;
                cursor += 1;
                continue;
            }
            if (/^(IN|CH|HS|CS)$/i.test(token.value)) {
                cls = token.value.toUpperCase();
                cursor += 1;
                continue;
            }
            type = token.value.toUpperCase();
            cursor += 1;
            break;
        }
        yield frame(
            line.text,
            tokens[Math.max(0, cursor - 1)]!,
            `TTL ${ttl}, class ${cls}, type ${type || "?"}.`,
            6,
        );
        step += 1;

        const data = resolveData(
            type,
            tokens.slice(cursor).map((token) => token.value),
            origin,
        );
        yield frame(line.text, tokens[tokens.length - 1]!, `Record data: ${data || "(empty)"}.`, 7);
        step += 1;

        records.push({ owner: ownerName, ttl, cls, type, data });
        yield frame(line.text, null, `Append ${type} record for ${ownerName}.`, 8);
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCharacters(
            records
                .map(
                    (record) =>
                        `${record.owner} ${record.ttl} ${record.cls} ${record.type} ${record.data}`,
                )
                .join(" | "),
        ).map((char) => ({ ...char, state: "sorted" as EntityState })),
        edges: [],
        description: `Done: ${records.length} resource record${records.length === 1 ? "" : "s"}.`,
        codeLineNumber: 9,
        layout: "text",
        meta: {
            origin,
            defaultTtl,
            owners: records.map((record) => record.owner),
            types: records.map((record) => record.type),
            ttls: records.map((record) => record.ttl),
            data: records.map((record) => record.data),
            count: records.length,
        },
    };
}

const module: AlgorithmModule = {
    id: "dns-zone-parsing",
    name: "DNS Zone Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(r)" },
    defaultInput: { zone: DEFAULT_ZONE },
    visualType: "text",
    run,
    pseudocode: [
        "start with the zone text, an origin, and a default TTL",
        "strip comments and join lines inside parentheses",
        "for each logical line, split it into tokens",
        "handle $ORIGIN and $TTL directives",
        "take the owner name, or inherit the previous owner",
        "expand @ and relative names with the current origin",
        "read an optional TTL and class, then the record type",
        "resolve and collect the remaining tokens as record data",
        "append the resource record to the zone",
        "done: return the records with resolved names and TTLs",
    ],
    education: {
        intuition:
            "A zone file is meant for humans, so it allows shortcuts: comments, multi-line records, inherited owners, and names relative to an origin. Parsing it means cleaning those away first, then reading each logical line as a small record header followed by type-specific data.",
        invariants: [
            "Every logical line is complete: parentheses are balanced before it is emitted.",
            "A record's owner is absolute and ends with a dot.",
            "The TTL of a record comes from its line when present, otherwise from $TTL.",
            "An indented line inherits the most recent explicit owner.",
        ],
        correctness:
            "Comment stripping respects quotes, and the parenthesis counter only emits a logical line at depth zero, so continuations cannot split a record. Token offsets come from a single forward scan, so each token maps to its exact source text. Names are expanded by appending the origin unless they are already absolute or equal @, which is the master file convention.",
        complexityRationale:
            "Each character is scanned a constant number of times: once for comments and continuations, once for tokens, and once for display. Records are the only structure that grows with the number of lines, so space is linear in the output.",
        uses: [
            "Validating zone files before a DNS server loads them",
            "Rendering a zone as a table or graph",
            "Migrating records between DNS providers",
            "Teaching how DNS names and TTLs are structured",
        ],
        references: [
            "RFC 1035, Domain Names: Implementation and Specification",
            "RFC 2308, Negative Caching of DNS Queries (TTL semantics)",
            "BIND 9 Administrator Reference Manual, Zone File section",
        ],
        workedExample:
            'With $ORIGIN example.com. and "mail 600 IN MX 10 mail.example.com.", the owner mail becomes mail.example.com. with TTL 600, class IN, type MX, and data "10 mail.example.com.".',
    },
};

export default module;
