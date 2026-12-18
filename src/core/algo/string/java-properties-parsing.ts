/**
 * java-properties-parsing.ts - Parsing Java .properties files.
 *
 * A properties file is a sequence of key-value pairs with a few old-fashioned
 * rules. A backslash at the end of a line continues it on the next line, the
 * key ends at the first unescaped =, :, or whitespace, and backslash escapes
 * cover tabs, newlines, the separator characters themselves, and \\uXXXX code
 * points. Lines whose first non-blank character is # or ! are comments.
 *
 *   Time:  O(total characters)
 *   Space: O(entries)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Pair {
    key: string;
    value: string;
}

function trailingBackslashes(text: string): number {
    let count = 0;
    for (let i = text.length - 1; i >= 0 && text[i] === "\\"; i -= 1) count += 1;
    return count;
}

function unescape(text: string): { value: string; escapes: number } {
    let value = "";
    let escapes = 0;
    const simple: Record<string, string> = { t: "\t", n: "\n", r: "\r", f: "\f" };
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i] ?? "";
        if (ch !== "\\") {
            value += ch;
            continue;
        }
        escapes += 1;
        const next = text[i + 1];
        if (next === undefined) {
            value += "\\";
            continue;
        }
        i += 1;
        if (next === "u") {
            const hex = text.slice(i + 1, i + 5);
            if (/^[0-9a-fA-F]{4}$/.test(hex)) {
                value += String.fromCharCode(Number.parseInt(hex, 16));
                i += 4;
            } else {
                value += "u";
            }
            continue;
        }
        value += simple[next] ?? next;
    }
    return { value, escapes };
}

function splitPair(line: string): { keyRaw: string; valueRaw: string } {
    let i = 0;
    while (i < line.length) {
        const ch = line[i] ?? "";
        if (ch === "\\") {
            i += 2;
            continue;
        }
        if (ch === "=" || ch === ":" || ch === " " || ch === "\t" || ch === "\f") break;
        i += 1;
    }
    const keyRaw = line.slice(0, i);
    while (i < line.length && /[ \t\f]/.test(line[i] ?? "")) i += 1;
    if (line[i] === "=" || line[i] === ":") i += 1;
    while (i < line.length && /[ \t\f]/.test(line[i] ?? "")) i += 1;
    return { keyRaw, valueRaw: line.slice(i) };
}

function entitiesFor(text: string, state: EntityState): VisualEntity[] {
    if (text.length === 0) {
        return [
            {
                id: "char-empty",
                type: "character" as const,
                label: "(empty)",
                value: "empty",
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: 0 },
            },
        ];
    }
    return makeCharacters(text).map((entity) => ({ ...entity, state }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { properties?: string } | null) ?? {};
    const text = (
        typeof task.properties === "string" && task.properties.length > 0
            ? task.properties
            : [
                  "# demo",
                  "greeting = hello",
                  "long = one,\\",
                  "       two",
                  "unicode = \\u00e9",
                  "! bang comment",
                  "path: C:\\\\temp",
              ].join("\n")
    ).slice(0, 400);

    const pairs: Pair[] = [];
    let logical = "";
    let step = 0;

    const frame = (
        entities: VisualEntity[],
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { entries: pairs.length, keys: pairs.map((p) => p.key).join(","), ...meta },
    });

    const handle = function* (logicalLine: string): Generator<VisualFrame, void, unknown> {
        yield frame(
            entitiesFor(logicalLine, "active"),
            `Complete logical line: ${logicalLine}.`,
            3,
            {},
        );
        step += 1;

        const { keyRaw, valueRaw } = splitPair(logicalLine);
        yield frame(
            entitiesFor(keyRaw, "comparing"),
            `The key ends at the first unescaped separator: ${keyRaw}.`,
            4,
            { keyRaw },
        );
        step += 1;

        yield frame(
            entitiesFor(valueRaw, "highlight"),
            `Skip separators and whitespace; the value is ${valueRaw}.`,
            5,
            { valueRaw },
        );
        step += 1;

        const key = unescape(keyRaw);
        const value = unescape(valueRaw);
        if (key.escapes + value.escapes > 0) {
            yield frame(
                entitiesFor(`${key.value}=${value.value}`, "sorted"),
                `Decoded ${key.escapes + value.escapes} escape sequences, including \\uXXXX when present.`,
                6,
                { escapes: key.escapes + value.escapes },
            );
            step += 1;
        }

        pairs.push({ key: key.value, value: value.value });
    };

    yield frame(
        entitiesFor("properties", "idle"),
        "Start with an empty entry list and an empty logical line.",
        0,
        {},
    );
    step += 1;

    for (const physical of text.split(/\r?\n/)) {
        const trimmed = physical.replace(/^\s+/, "");
        if (logical === "") {
            if (trimmed.length === 0 || trimmed.startsWith("#") || trimmed.startsWith("!")) {
                yield frame(
                    entitiesFor(trimmed, "idle"),
                    `Skip comment or blank line: ${trimmed || "(blank)"}.`,
                    1,
                    { comment: trimmed },
                );
                step += 1;
                continue;
            }
            logical = trimmed;
        } else {
            logical += trimmed;
        }

        if (trailingBackslashes(logical) % 2 === 1) {
            logical = logical.slice(0, -1);
            yield frame(
                entitiesFor(logical, "highlight"),
                "The logical line ends with an odd backslash, so continue on the next physical line.",
                2,
                { continued: true },
            );
            step += 1;
            continue;
        }

        yield* handle(logical);
        logical = "";
    }

    if (logical !== "") yield* handle(logical);

    const entries = JSON.stringify(Object.fromEntries(pairs.map((p) => [p.key, p.value])));
    yield frame(
        entitiesFor(pairs.map((p) => p.key).join(" "), "sorted"),
        `Done: ${pairs.length} entries with keys ${pairs.map((p) => p.key).join(", ")}.`,
        7,
        { entries: pairs.length, serialized: entries },
    );
}

const module: AlgorithmModule = {
    id: "java-properties-parsing",
    name: "Java Properties Parsing",
    category: "string",
    complexity: { time: "O(total characters)", space: "O(entries)" },
    defaultInput: {
        properties: [
            "# demo",
            "greeting = hello",
            "long = one,\\",
            "       two",
            "unicode = \\u00e9",
            "! bang comment",
            "path: C:\\\\temp",
        ].join("\n"),
    },
    visualType: "text",
    run,
    pseudocode: [
        "start with an empty entry list and an empty logical line",
        "read a physical line; skip comments starting with # or !",
        "if the line ends with an odd number of backslashes, continue on the next line",
        "strip leading whitespace from the logical line",
        "find the first unescaped =, :, or whitespace to end the key",
        "skip the separator and any following whitespace",
        "decode escapes in the key and value, including \\uXXXX",
        "store the pair and repeat until the input ends",
    ],
    education: {
        intuition:
            "Properties files predate modern configuration formats, so their grammar is defined by a handful of line rules rather than a tree. The central trick is the logical line: a trailing odd backslash glues physical lines together before anything else is parsed. After that, a key runs to the first unescaped separator and the rest is the value.",
        invariants: [
            "A logical line never ends with an odd number of backslashes.",
            "Every separator character inside a key or value is escaped with a backslash.",
            "Duplicate keys keep the last value because entries are stored in a map.",
        ],
        correctness:
            "Joining continuation lines before parsing matches the specification, which defines properties in terms of logical lines. Scanning for the key terminator while skipping escaped characters ensures that an escaped = or : stays inside the key. Unescaping then maps each escape to the character it denotes, with \\uXXXX read as four hexadecimal digits. These steps are inverse to the writer's escaping, so the parsed map equals the file's intended entries.",
        complexityRationale:
            "Each character is read once while building logical lines and once while scanning or unescaping, and the work per character is constant. The map of entries uses space proportional to the number of distinct keys and their values.",
        uses: [
            "Reading Java build and application configuration",
            "Parsing resource bundles for localization",
            "Loading legacy key-value configuration in tools that still emit it",
        ],
        references: [
            "Oracle Java Documentation, java.util.Properties",
            "Unicode Consortium, The Unicode Standard, code point notation",
            "Bloch, J. Effective Java, Third Edition, Addison-Wesley, 2018",
        ],
        workedExample:
            "For path: C:\\\\temp the key is path and the value is C:\\temp after unescaping the doubled backslashes. For unicode = \\u00e9 the four hex digits decode to the code point U+00E9, the letter e with an acute accent. The line long = one,\\ followed by two joins into one logical line before parsing.",
    },
};

export default module;
