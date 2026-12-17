/**
 * vcard-parsing.ts – vCard 4.0 Content-Line Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A vCard is a sequence of content lines such as
 *
 *     EMAIL;TYPE=work:ada@example.com
 *
 * Each line has a name, optional parameters after semicolons, and a value after
 * the first unescaped colon. Long lines may be folded: a line break followed by
 * a space or tab continues the previous line. Values may contain escapes such
 * as `\,` for a literal comma, `\;` for a semicolon, `\\` for a backslash, and
 * `\n` for a newline. This module unfolds the card, splits every line, and
 * decodes the escapes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every character is visited a constant number of times
 *   Space: O(n) – the unfolded text and the parsed properties
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The unfolded card is drawn as character boxes.
 *   - The line being parsed is PINK (highlight).
 *   - The property name is YELLOW (comparing) and the value is BLUE (active).
 *   - Finished lines are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Folding is undone before any line is split, so a property may span lines.
 *   - The first unescaped colon separates the left part from the value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Property {
    group: string;
    name: string;
    params: string[];
    value: string;
}

const DEFAULT_TEXT = [
    "BEGIN:VCARD",
    "VERSION:4.0",
    "FN:Ada Lo",
    " velace",
    "N:Lovelace;Ada;;;",
    "EMAIL;TYPE=work:ada@example.com",
    "NOTE:First programmer\\, mathematician",
    "END:VCARD",
].join("\n");

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

function indexOfUnescaped(text: string, target: string): number {
    for (let i = 0; i < text.length; i += 1) {
        if (text[i] === "\\") {
            i += 1;
            continue;
        }
        if (text[i] === target) return i;
    }
    return -1;
}

function unescapeValue(value: string): string {
    let out = "";
    for (let i = 0; i < value.length; i += 1) {
        const char = value[i] as string;
        if (char === "\\" && i + 1 < value.length) {
            const next = value[i + 1] as string;
            out += next === "n" || next === "N" ? "\n" : next;
            i += 1;
        } else {
            out += char;
        }
    }
    return out;
}

/**
 * The vCard parsing generator.
 *
 * @param input `{ text }` – the raw vCard text.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const raw = typeof task.text === "string" ? task.text : DEFAULT_TEXT;

    const normalized = raw.replace(/\r\n?/g, "\n");
    const unfolded = normalized.replace(/\n[ \t]/g, "");
    const lines: string[] = [];
    const starts: number[] = [];
    let offset = 0;
    for (const line of unfolded.split("\n")) {
        if (line.length > 0) {
            lines.push(line);
            starts.push(offset);
        }
        offset += line.length + 1;
    }

    let step = 0;
    const properties: Property[] = [];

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
        meta: { properties: properties as unknown as MetaValue, ...extra },
    });

    yield frame(
        `Normalize line endings and unfold continuation lines: ${lines.length} content line(s).`,
        0,
        new Map(),
    );
    step += 1;

    yield frame(`Split the unfolded card into ${lines.length} content line(s).`, 1, new Map());
    step += 1;

    for (let li = 0; li < lines.length; li += 1) {
        const line = lines[li] as string;
        const start = starts[li] as number;
        const lineStates = new Map<number, EntityState>();
        for (let i = 0; i < line.length; i += 1) lineStates.set(start + i, "highlight");

        yield frame(`Read line ${li + 1}: "${line}".`, 2, lineStates);
        step += 1;

        const colon = indexOfUnescaped(line, ":");
        const left = colon >= 0 ? line.slice(0, colon) : line;
        const rawValue = colon >= 0 ? line.slice(colon + 1) : "";
        const parts = left.split(";");
        let name = parts[0] ?? "";
        let group = "";
        const dot = name.lastIndexOf(".");
        if (dot >= 0) {
            group = name.slice(0, dot);
            name = name.slice(dot + 1);
        }
        const params: string[] = [];
        for (let k = 1; k < parts.length; k += 1) {
            const part = parts[k] as string;
            params.push(part);
        }

        const nameStates = new Map<number, EntityState>(lineStates);
        for (let i = 0; i < left.length; i += 1) nameStates.set(start + i, "comparing");
        yield frame(`Property name "${name}" with ${params.length} parameter(s).`, 3, nameStates);
        step += 1;

        const value = unescapeValue(rawValue);
        const valueStates = new Map<number, EntityState>(lineStates);
        for (let i = colon + 1; i < line.length; i += 1) valueStates.set(start + i, "active");
        yield frame(`Decode the value "${rawValue}" into "${value}".`, 4, valueStates);
        step += 1;

        properties.push({ group, name, params, value });
        const doneStates = new Map<number, EntityState>();
        for (let i = 0; i < line.length; i += 1) doneStates.set(start + i, "sorted");
        yield frame(`Store ${name} = "${value}".`, 5, doneStates, { line: li + 1, name });
        step += 1;
        if (name.toUpperCase() === "END" && value.toUpperCase() === "VCARD") break;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < unfolded.length; i += 1) finalStates.set(i, "sorted");
    yield frame(`Parsed ${properties.length} properties from the vCard.`, 6, finalStates, {
        line: lines.length,
        name: "END",
    });
}

/** The vCard Parsing module, registered with the engine. */
const module: AlgorithmModule = {
    id: "vcard-parsing",
    name: "vCard Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "text",
    run,
    pseudocode: [
        "normalize line endings and unfold continuation lines",
        "split the unfolded card into content lines",
        "for each line, find the first unescaped colon",
        "split the left part on semicolons into name and parameters",
        "decode escapes in the value",
        "store the property with its name, parameters, and value",
        "stop at END:VCARD and return all parsed properties",
    ],
    education: {
        intuition:
            "vCard is a line-oriented format with three layers: folding, structure, and escaping. Undoing folding first means every logical line is complete, so a single pass can then split each line at its colon, peel parameters off the left side, and translate escape sequences inside the value.",
        invariants: [
            "After unfolding, no line begins with a space or tab that came from a continuation.",
            "The first unescaped colon separates the property name and parameters from the value.",
            "Every backslash in a stored value has been consumed as part of an escape.",
        ],
        correctness:
            "Unfolding reverses the RFC 6350 folding rule by deleting exactly the line break and the single following whitespace character. Scanning for an unescaped colon finds the separator because escaped colons are preceded by a backslash and are skipped. Splitting the left part on semicolons yields the name followed by parameters, and the escape decoder maps each two-character sequence to its intended character, so the stored property is exactly the logical content line.",
        complexityRationale:
            "Normalization, unfolding, and parsing each scan the text a constant number of times, so the total time is linear in the input length. The unfolded copy and the property list together use O(n) space.",
        uses: [
            "Reading contact cards exported from mail and phone applications",
            "Calendar and directory synchronization pipelines",
            "Validating and normalizing user-supplied contact data",
        ],
        references: [
            "Perreault, RFC 6350: vCard Format Specification, 2011",
            "Dawson and Stenerson, RFC 2426: vCard MIME Directory Profile, 1998",
        ],
        workedExample:
            "The folded input `FN:Ada Lo` / ` velace` unfolds to `FN:Ada Lovelace`. The colon splits it into the left part `FN` and the value `Ada Lovelace`. The line `EMAIL;TYPE=work:ada@example.com` instead yields the name `EMAIL`, the parameter `TYPE=work`, and the value `ada@example.com`.",
    },
};

export default module;
