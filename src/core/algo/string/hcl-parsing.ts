/**
 * hcl-parsing.ts – HashiCorp Configuration Language (Attribute Subset)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HCL is the configuration language used by Terraform and many HashiCorp
 * tools. This module parses the attribute subset: `key = value` lines where the
 * value is a quoted string, a number, a boolean, or a bracketed list. Blank
 * lines and `#` or `//` comments are skipped, and each pair is stored in an
 * object keyed by its identifier.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each character is scanned a constant number of times
 *   Space: O(n) for the character cells and O(k) for k attributes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The source is a row of character boxes.
 *   - The token under inspection is YELLOW (comparing) or PINK (highlight).
 *   - A completed line is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Identifiers are read before their values, so errors are localized.
 *   - The list value reuses the same value parser recursively.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame, MetaValue } from "@/types";
import { makeCharacters } from "./string-util";

/** A parsed HCL value in the supported subset. */
type HclValue = string | number | boolean | HclValue[];

/** The source used when no input is provided. */
const DEFAULT_SOURCE = [
    "# server config",
    'name = "opencode"',
    "port = 8080",
    'tags = ["fast", "small"]',
    "enabled = true",
].join("\n");

/**
 * Split a list body on top-level commas, respecting quotes and nesting.
 *
 * @param text The text between the surrounding brackets.
 * @returns The trimmed element texts.
 */
function splitTopLevel(text: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let quote = false;
    let start = 0;
    for (let i = 0; i < text.length; i += 1) {
        const char = text[i];
        if (char === '"') {
            quote = !quote;
        } else if (!quote && (char === "[" || char === "{")) {
            depth += 1;
        } else if (!quote && (char === "]" || char === "}")) {
            depth -= 1;
        } else if (!quote && depth === 0 && char === ",") {
            parts.push(text.slice(start, i));
            start = i + 1;
        }
    }
    parts.push(text.slice(start));
    return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

/**
 * Parse one value in the supported subset.
 *
 * @param raw The raw value text.
 * @returns The parsed value.
 */
function parseValue(raw: string): HclValue {
    const text = raw.trim();
    if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) return text.slice(1, -1);
    if (text === "true") return true;
    if (text === "false") return false;
    if (text.startsWith("[") && text.endsWith("]")) return splitTopLevel(text.slice(1, -1)).map(parseValue);
    const number = Number(text);
    return text.length > 0 && Number.isFinite(number) ? number : text;
}

/**
 * The HCL attribute parser generator.
 *
 * @param input `{ source }` – the configuration text.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { source?: string } | null) ?? {};
    const source = typeof task.source === "string" ? task.source : DEFAULT_SOURCE;
    const lines = source.split("\n");
    const result: Record<string, HclValue> = {};

    let step = 0;
    let offset = 0;

    const makeFrame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCharacters(source).map((char) => {
            const index = Number(char.metadata["index"]);
            return { ...char, state: states.get(index) ?? "idle" } as VisualEntity;
        }),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    const highlight = (from: number, to: number, state: EntityState): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = from; i < to; i += 1) states.set(i, state);
        return states;
    };

    yield makeFrame("Start at the first character of the input.", 0, new Map(), { line: 0 });
    step += 1;

    for (let lineNumber = 0; lineNumber < lines.length; lineNumber += 1) {
        const line = lines[lineNumber] ?? "";
        const lineStart = offset;
        offset += line.length + 1;
        const trimmed = line.trim();

        yield makeFrame(`Line ${lineNumber + 1}: skip whitespace and comments around "${trimmed}".`, 1, new Map(), {
            line: lineNumber,
        });
        step += 1;

        if (trimmed.length === 0 || trimmed.startsWith("#") || trimmed.startsWith("//")) continue;

        const match = /^([A-Za-z_][\w-]*)\s*=\s*(.*)$/.exec(trimmed);
        if (!match) continue;

        const key = match[1] ?? "";
        const rawValue = match[2] ?? "";
        const keyStart = lineStart + Math.max(0, line.indexOf(key));

        yield makeFrame(`Read the identifier "${key}".`, 2, highlight(keyStart, keyStart + key.length, "comparing"), {
            key,
        });
        step += 1;

        const equals = line.indexOf("=");

        yield makeFrame(`Expect "=" after "${key}".`, 3, highlight(lineStart + equals, lineStart + equals + 1, "pivot"), {
            key,
        });
        step += 1;

        const valueStart = lineStart + Math.max(equals + 1, line.indexOf(rawValue, equals + 1));

        yield makeFrame(`Parse the value "${rawValue}".`, 4, highlight(valueStart, valueStart + rawValue.length, "highlight"), {
            key,
        });
        step += 1;

        result[key] = parseValue(rawValue);

        yield makeFrame(
            `Store ${key} = ${JSON.stringify(result[key])}.`,
            5,
            highlight(lineStart, lineStart + line.length, "sorted"),
            { key },
        );
        step += 1;

        yield makeFrame(`Continue after line ${lineNumber + 1}.`, 6, new Map(), { line: lineNumber });
        step += 1;
    }

    const doneStates = new Map<number, EntityState>();
    for (let i = 0; i < source.length; i += 1) doneStates.set(i, "sorted");

    yield makeFrame(`Done: parsed ${Object.keys(result).length} attribute(s).`, 7, doneStates, {
        attributes: Object.keys(result).length,
        result: result as unknown as MetaValue,
    });
}

/** The HCL attribute parser module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "HCL reads one assignment per line: an identifier, an equals sign, and a value. Values are either scalars or bracketed lists, and comments run to the end of the line. Parsing line by line keeps the state small: a key, a value, and the growing result object.",
        invariants: [
            "Every stored entry was produced by a line matching identifier = value.",
            "The value parser consumes exactly the text after the equals sign.",
        ],
        correctness:
            "The line pattern accepts exactly the attribute form and captures the whole value text. By induction over lines, the result object contains one correct entry per accepted line and nothing else, because comments and blank lines are skipped and malformed lines are ignored. List values recurse through the same parser, so nested lists keep their structure.",
        complexityRationale:
            "Each line is scanned once for its pattern and once per token highlight, which is constant work per character. Storing k attributes costs O(k) beyond the source, so time is O(n) and space is O(n) for the cells plus O(k).",
        uses: [
            "Reading Terraform-style configuration files",
            "Teaching tokenization and recursive-descent value parsing",
            "Lightweight configuration in developer tools",
        ],
        references: [
            "HashiCorp, HCL Native Syntax Specification",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools",
        ],
        workedExample:
            'For `port = 8080`, the identifier is "port", the value text is "8080", and Number("8080") stores the number 8080. For `tags = ["a", "b"]` the brackets are stripped and the body is split into two quoted strings.',
    },
    id: "hcl-parsing",
    name: "HCL Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // A comment, a string, a number, a list, and a boolean exercise every branch.
    defaultInput: { source: DEFAULT_SOURCE },
    visualType: "text",
    run,
    pseudocode: [
        "start at the first character of the input",
        "skip whitespace and comments",
        "read an identifier key",
        "expect = after the key",
        "parse the value: string, number, boolean, or list",
        "store the key/value pair in the result",
        "continue with the next line",
        "done: return the parsed attributes",
    ],
};

export default module;
