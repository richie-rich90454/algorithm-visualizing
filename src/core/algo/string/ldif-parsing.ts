/**
 * ldif-parsing.ts - LDAP Data Interchange Format Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LDIF is a line-oriented text format for directory entries:
 *
 *     dn: cn=Ada Lovelace,dc=example,dc=com
 *     objectClass: person
 *     description:: Q29tcGlsZXIgcGlvbmVlcg==
 *
 * A line beginning with a single space continues the previous line. A blank
 * line ends the current record. Comments start with `#`. An attribute value
 * after `name:` is plain text, after `name::` it is base64, and after `name:<`
 * it is a URL. This module unfolds the text, splits records, and decodes the
 * values.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - every character is visited a constant number of times
 *   Space: O(n) - the unfolded text and the parsed records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The unfolded LDIF is drawn as character boxes.
 *   - The current line is PINK (highlight).
 *   - The attribute name is YELLOW (comparing) and the value is BLUE (active).
 *   - Completed records are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Attribute {
    name: string;
    value: string;
    encoding: "text" | "base64" | "url";
}

interface LdifRecord {
    attributes: Attribute[];
}

const DEFAULT_TEXT = [
    "dn: cn=Ada Lovelace,dc=example,dc=com",
    "objectClass: person",
    "cn: Ada Lovelace",
    "description: First programmer of",
    " the analytical engine",
    "",
    "dn: cn=Grace Hopper,dc=example,dc=com",
    "objectClass: person",
    "cn: Grace Hopper",
    "description:: Q29tcGlsZXIgcGlvbmVlcg==",
    "# end of directory export",
].join("\r\n");

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

function decodeBase64(value: string): string {
    try {
        const binary = atob(value.replace(/\s+/g, ""));
        return new TextDecoder().decode(Uint8Array.from(binary, (ch) => ch.charCodeAt(0)));
    } catch {
        return value;
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const raw = (typeof task.text === "string" ? task.text : DEFAULT_TEXT).slice(0, 400);

    const normalized = raw.replace(/\r\n?/g, "\n");
    const unfoldedLines: string[] = [];
    for (const line of normalized.split("\n")) {
        if (line.startsWith(" ") && unfoldedLines.length > 0) {
            unfoldedLines[unfoldedLines.length - 1] =
                (unfoldedLines[unfoldedLines.length - 1] ?? "") + line.slice(1);
        } else {
            unfoldedLines.push(line);
        }
    }
    const unfolded = unfoldedLines.join("\n");
    const starts: number[] = [];
    let offset = 0;
    for (const line of unfoldedLines) {
        starts.push(offset);
        offset += line.length + 1;
    }

    let step = 0;
    const records: LdifRecord[] = [];
    let current: LdifRecord | null = null;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(unfolded, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            records: records as unknown as MetaValue,
            current: (current?.attributes ?? []) as unknown as MetaValue,
            ...extra,
        },
    });

    yield frame(`Normalize line endings and unfold ${unfoldedLines.length} line(s).`, 0, new Map());
    step += 1;

    for (let li = 0; li < unfoldedLines.length; li += 1) {
        const line = unfoldedLines[li] as string;
        const start = starts[li] ?? 0;
        const lineStates = new Map<number, EntityState>();
        for (let i = 0; i < line.length; i += 1) lineStates.set(start + i, "highlight");

        if (line.startsWith("#")) {
            yield frame(`Skip comment line ${li + 1}.`, 1, lineStates, { line: li + 1 });
            step += 1;
            continue;
        }

        if (line.length === 0) {
            if (current) {
                records.push(current);
                current = null;
            }
            yield frame(
                `Blank line ${li + 1}: finish the current record (${records.length} total).`,
                2,
                lineStates,
                {
                    line: li + 1,
                },
            );
            step += 1;
            continue;
        }

        const colon = line.indexOf(":");
        const name = colon >= 0 ? line.slice(0, colon) : line;
        const rest = colon >= 0 ? line.slice(colon + 1) : "";
        const nameStates = new Map<number, EntityState>(lineStates);
        for (let i = 0; i < name.length; i += 1) nameStates.set(start + i, "comparing");
        yield frame(`Split "${line}" at its first colon into ${name} and a value.`, 3, nameStates, {
            line: li + 1,
            name,
        });
        step += 1;

        let encoding: Attribute["encoding"] = "text";
        let value = rest.startsWith(" ") ? rest.slice(1) : rest;
        if (rest.startsWith(":")) {
            encoding = "base64";
            value = decodeBase64(rest.slice(1).trim());
        } else if (rest.startsWith("<")) {
            encoding = "url";
            value = rest.slice(1).trim();
        }

        const valueStates = new Map<number, EntityState>(lineStates);
        for (let i = colon + 1; i < line.length; i += 1) valueStates.set(start + i, "active");
        yield frame(`Decode ${encoding} value for ${name}.`, 4, valueStates, {
            line: li + 1,
            name,
            encoding,
        });
        step += 1;

        current ??= { attributes: [] };
        current.attributes.push({ name, value, encoding });
    }

    if (current) records.push(current);
    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < unfolded.length; i += 1) finalStates.set(i, "sorted");
    yield frame(
        `Done: ${records.length} record(s) with ${records.reduce((sum, record) => sum + record.attributes.length, 0)} attribute(s).`,
        5,
        finalStates,
    );
}

const module: AlgorithmModule = {
    id: "ldif-parsing",
    name: "LDIF Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "text",
    run,
    pseudocode: [
        "normalize line endings and unfold continuation lines",
        "skip comment lines that start with a hash",
        "on a blank line finish the current record",
        "split each line at its first colon into a name and a value",
        "decode a value after a second colon as base64, or after a less-than sign as a URL",
        "return the records with their attributes",
    ],
    education: {
        intuition:
            "LDIF groups attribute lines into records by blank lines, so parsing is mostly bookkeeping: first glue continuation lines back together, then decide for each line whether it is a comment, a record boundary, or an attribute. The only content trick is that the character right after the first colon says how the value is encoded.",
        invariants: [
            "A continuation line never starts a new attribute; its leading space is removed and it extends the previous line.",
            "A record contains only the attribute lines since the previous blank line.",
            "A value after a single colon is text, after a double colon is base64, and after a colon and a less-than sign is a URL.",
        ],
        correctness:
            "Unfolding removes exactly one leading space from each continuation line, which is the inverse of the LDIF folding rule. Splitting on blank lines partitions the attribute lines into records, and the first colon is always the name-value separator because attribute names cannot contain a colon. Decoding base64 with a standard decoder returns the original bytes, so each stored attribute equals the value that the directory entry intended.",
        complexityRationale:
            "Every line is scanned once to unfold it and once to split it, and base64 decoding is linear in the value length, so the total time is linear in the input size. The unfolded copy and the record list use O(n) space.",
        uses: [
            "Importing and exporting directory entries with ldapadd and ldapsearch",
            "Migrating user accounts between LDAP servers",
            "Diffing directory changes in configuration management",
        ],
        references: [
            "Zeilenga, RFC 2849: The LDAP Data Interchange Format (LDIF) - Technical Specification, 2000",
            "Howes, Smith, and Good, RFC 2251: Lightweight Directory Access Protocol (v3), 1997",
        ],
        workedExample:
            "The two lines `description: First programmer of` and ` the analytical engine` unfold to one attribute whose value is `First programmer of the analytical engine`. The line `description:: Q29tcGlsZXIgcGlvbmVlcg==` has a second colon, so the value is base64 and decodes to `Compiler pioneer`.",
    },
};

export default module;
