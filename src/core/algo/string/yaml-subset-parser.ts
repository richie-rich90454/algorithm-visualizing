/**
 * yaml-subset-parser.ts – Indentation-Based YAML Subset Parser
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * YAML uses indentation instead of braces to describe nested mappings and
 * sequences. This module parses the common block subset: `key: value` mapping
 * entries, `key:` followed by an indented block, and `- item` sequence items.
 * Comments and blank lines are skipped. Scalars are recognized as integers,
 * decimals, booleans, null, or plain strings.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each source line is read and consumed once
 *   Space: O(n) for the parsed value and the line index
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every source line is shown, separated by " | ".
 *   - The line being processed is YELLOW (comparing).
 *   - Earlier lines are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Indentation is the only nesting signal.
 *   - A recursive descent over the line list keeps the parser short.
 *   - Malformed lines are skipped instead of throwing, because the module
 *     contract requires `run` to never throw.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** A parsed YAML value. */
type YamlValue = string | number | boolean | null | YamlValue[] | { [key: string]: YamlValue };

/** A meaningful source line with its indentation. */
interface Entry {
    index: number;
    indent: number;
    text: string;
}

/** Mutable position in the entry list, shared by recursive calls. */
interface Cursor {
    i: number;
}

type YamlEventKind = "read" | "indent" | "map" | "nested" | "seq";

/** One parser event, turned into a visual frame by `run`. */
interface YamlEvent {
    line: number;
    kind: YamlEventKind;
    detail: string;
}

/** Map each event kind onto its pseudocode line. */
const CODE_LINE: Record<YamlEventKind, number> = {
    read: 1,
    indent: 2,
    map: 3,
    nested: 4,
    seq: 5,
};

/**
 * Convert a raw scalar token to a typed value.
 *
 * @param raw The text after the colon or dash.
 * @returns The parsed scalar.
 */
function scalar(raw: string): YamlValue {
    const value = raw.trim();
    if (value === "true") return true;
    if (value === "false") return false;
    if (value === "null" || value === "~") return null;
    if (/^-?\d+$/.test(value)) return Number(value);
    if (/^-?\d+\.\d+$/.test(value)) return Number(value);
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
        return value.slice(1, -1);
    }
    if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
        return value.slice(1, -1);
    }
    return value;
}

/**
 * Recursive descent over the meaningful YAML lines.
 *
 * @param entries All meaningful lines.
 * @param cursor Shared position in `entries`.
 * @param indent Indentation of the block being parsed.
 * @returns The parsed block value.
 */
function* parseBlock(
    entries: Entry[],
    cursor: Cursor,
    indent: number,
): Generator<YamlEvent, YamlValue, unknown> {
    const first = entries[cursor.i];
    if (first === undefined || first.indent < indent) {
        return null;
    }

    if (first.text.startsWith("- ")) {
        const result: YamlValue[] = [];
        while (cursor.i < entries.length) {
            const entry = entries[cursor.i];
            if (entry === undefined || entry.indent !== indent || !entry.text.startsWith("- ")) {
                break;
            }
            yield { line: entry.index, kind: "read", detail: entry.text };
            yield { line: entry.index, kind: "seq", detail: `item ${result.length + 1}` };
            const rest = entry.text.slice(2).trim();
            cursor.i += 1;
            if (rest === "") {
                const next = entries[cursor.i];
                result.push(
                    next && next.indent > indent
                        ? yield* parseBlock(entries, cursor, next.indent)
                        : null,
                );
            } else {
                result.push(scalar(rest));
            }
        }
        return result;
    }

    const result: { [key: string]: YamlValue } = {};
    while (cursor.i < entries.length) {
        const entry = entries[cursor.i];
        if (entry === undefined || entry.indent !== indent || entry.text.startsWith("- ")) {
            break;
        }
        yield { line: entry.index, kind: "read", detail: entry.text };
        yield { line: entry.index, kind: "indent", detail: `indent ${entry.indent}` };
        const match = /^([^:]+):(.*)$/.exec(entry.text);
        cursor.i += 1;
        if (match === null) {
            continue;
        }
        const key = (match[1] ?? "").trim();
        const rest = (match[2] ?? "").trim();
        if (rest === "") {
            yield { line: entry.index, kind: "nested", detail: key };
            const next = entries[cursor.i];
            // A deeper block nests under the key; a dash line at the same
            // indentation is still the key's sequence. Anything else is a
            // sibling and must not be swallowed as the empty value.
            if (
                next &&
                (next.indent > indent || (next.indent === indent && next.text.startsWith("- ")))
            ) {
                result[key] = yield* parseBlock(entries, cursor, next.indent);
            } else {
                result[key] = null;
            }
        } else {
            result[key] = scalar(rest);
            yield { line: entry.index, kind: "map", detail: `${key} = ${String(result[key])}` };
        }
    }
    return result;
}

/**
 * Build the frame entities for the source display.
 *
 * @param display All source lines joined for the text layout.
 * @param offsets Start index of each source line inside `display`.
 * @param rawLines The original source lines.
 * @param line Index of the line to highlight.
 * @param allSorted When true every character is painted as done.
 * @returns Character entities.
 */
function makeView(
    display: string,
    offsets: number[],
    rawLines: string[],
    line: number,
    allSorted = false,
): VisualEntity[] {
    const states = new Map<number, EntityState>();
    if (allSorted) {
        for (let k = 0; k < display.length; k += 1) {
            states.set(k, "sorted");
        }
    } else {
        const start = offsets[line] ?? 0;
        const end = start + (rawLines[line]?.length ?? 0);
        for (let k = 0; k < start; k += 1) {
            states.set(k, "visited");
        }
        for (let k = start; k < end; k += 1) {
            states.set(k, "comparing");
        }
    }
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The YAML subset parser generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const source =
        typeof task.text === "string"
            ? task.text
            : [
                  "name: algorithm",
                  "depth: 2",
                  "tags:",
                  "  - sorting",
                  "  - search",
                  "config:",
                  "  enabled: true",
              ].join("\n");

    const rawLines = source.split(/\r?\n/);
    const offsets: number[] = [];
    let offset = 0;
    for (const raw of rawLines) {
        offsets.push(offset);
        offset += raw.length + 3;
    }
    const display = rawLines.join(" | ");

    const entries: Entry[] = [];
    rawLines.forEach((raw, index) => {
        const text = raw.trim();
        if (text !== "" && !text.startsWith("#")) {
            entries.push({ index, indent: raw.length - raw.trimStart().length, text });
        }
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeView(display, offsets, rawLines, 0),
        edges: [],
        description: `Parsing ${entries.length} meaningful YAML line(s).`,
        codeLineNumber: 0,
        layout: "text",
        meta: { line: 0, kind: "start" },
    };
    step += 1;

    const cursor: Cursor = { i: 0 };
    const events = parseBlock(entries, cursor, entries[0]?.indent ?? 0);
    let result: YamlValue = null;
    while (true) {
        const next = events.next();
        if (next.done) {
            result = next.value;
            break;
        }
        const event = next.value;
        yield {
            stepNumber: step,
            entities: makeView(display, offsets, rawLines, event.line),
            edges: [],
            description: `${event.kind} on line ${event.line + 1}: ${event.detail}`,
            codeLineNumber: CODE_LINE[event.kind],
            layout: "text",
            meta: { line: event.line + 1, kind: event.kind },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeView(display, offsets, rawLines, 0, true),
        edges: [],
        description: `Parsed value: ${JSON.stringify(result)}.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { line: rawLines.length, kind: "done", parsed: JSON.stringify(result) },
    };
}

/** The YAML subset parser module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Read the lines from top to bottom. A line's indentation says which block it belongs to: deeper lines are children of the previous key or dash. A line ending in a colon opens a nested block; a line starting with a dash appends to a sequence; anything else is a key with a scalar value.",
        invariants: [
            "Every line consumed by a recursive call has indentation at least the block's indentation.",
            "The parsed value so far is exactly the value of the lines consumed so far.",
        ],
        correctness:
            "The parser is a recursive descent keyed on indentation. At each block, lines at exactly that indentation are consumed; a key with an empty value delegates the following deeper lines to a child call, and a dash delegates a nested item the same way. Since the line index only moves forward, every line is consumed once and the assembled tree matches the source structure.",
        complexityRationale:
            "Each meaningful line is examined a constant number of times and the cursor never moves backward, so time is linear. The parsed tree and the line array both hold O(n) data.",
        uses: [
            "Reading configuration files and CI pipeline definitions",
            "Front-matter in documentation and static-site content",
            "Teaching indentation-sensitive parsing",
        ],
        references: [
            "YAML 1.2 Specification, yaml.org",
            "Aho, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools",
        ],
        workedExample:
            'For "tags:\\n  - a\\n  - b", the key tags has an empty value, so a child block is parsed at the dash indentation; the two dash lines become the array ["a", "b"], and the root becomes {tags: ["a", "b"]}.',
    },
    id: "yaml-subset-parser",
    name: "YAML Subset Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Exercises a scalar mapping, a sequence, and a nested mapping.
    defaultInput: {
        text: "name: algorithm\ndepth: 2\ntags:\n  - sorting\n  - search\nconfig:\n  enabled: true",
    },
    visualType: "text",
    run,
    pseudocode: [
        "start with the YAML lines and an empty result",
        "read the next non-empty, non-comment line",
        "measure its indentation to decide which block it belongs to",
        "store a scalar mapping entry as key and value",
        "on an empty value, parse the nested block that follows",
        "append a dash line to the current sequence",
        "done: return the parsed value",
    ],
};

export default module;
