/**
 * utf7-encoding.ts – UTF-7 encoding (RFC 2152)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * UTF-7 keeps ASCII readable and escapes everything else. Characters in the
 * direct set are copied verbatim, a literal plus sign is written as "+-", and
 * every maximal run of other characters is written between a "+" and a "-" as
 * modified base64 over the UTF-16 big-endian bit stream of the run. Because the
 * run length is not fixed, the decoder simply reads base64 symbols until it
 * meets the terminating "-".
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every character is visited once
 *   Space: O(n) for the output and the pending run
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The character being read is YELLOW (comparing).
 *   - The base64 run in progress is PINK (highlight).
 *   - Copied direct characters are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - ASCII text stays human-readable.
 *   - The "+" character must be escaped, so the decoder can find run starts.
 *   - Padding is omitted; a partial final group is padded with zero bits.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Modified base64 alphabet used inside a UTF-7 run (no padding). */
const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Set D from RFC 2152: always safe to write directly. */
const SET_D = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'(),-./:? \t\r\n";

/** Set O from RFC 2152: optionally direct; this encoder writes them directly. */
const SET_O = "!\"#$%&*;<=>@[]^_`{|}";

const DIRECT = new Set(`${SET_D}${SET_O}`.split(""));

/**
 * One character entity per character of a row.
 *
 * @param text The row text.
 * @param kind Id prefix, so input and output rows do not collide.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function row(text: string, kind: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text, kind).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The sixteen bits of a UTF-16 code unit, most significant first.
 *
 * @param unit The code unit.
 * @returns Bit values.
 */
function unitBits(unit: number): number[] {
    const bits: number[] = [];
    for (let k = 15; k >= 0; k -= 1) bits.push((unit >> k) & 1);
    return bits;
}

/**
 * Encode a bit sequence as modified base64, padding the last group with zeros.
 *
 * @param bits The bit sequence.
 * @returns Base64 symbols.
 */
function modifiedBase64(bits: number[]): string {
    let out = "";
    for (let i = 0; i < bits.length; i += 6) {
        let value = 0;
        for (let k = 0; k < 6; k += 1) value = (value << 1) | (bits[i + k] ?? 0);
        out += BASE64_ALPHABET[value] ?? "A";
    }
    return out;
}

/**
 * The UTF-7 encoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : "Hi ☺ + 世界!").slice(0, 40);

    let step = 0;
    let output = "";
    const runBits: number[] = [];

    yield {
        stepNumber: step,
        entities: row(text, "in"),
        edges: [],
        description: `Encode "${text}" as UTF-7: direct characters stay, the rest become base64 runs.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { length: text.length, direct: [...DIRECT].length, runBits: 0 },
    };
    step += 1;

    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i] ?? "";
        const unit = text.charCodeAt(i);
        const code = unit.toString(16).toUpperCase().padStart(4, "0");

        yield {
            stepNumber: step,
            entities: row(output, "out"),
            edges: [],
            description: `Read character ${i}: "${ch}" (U+${code}).`,
            codeLineNumber: 1,
            layout: "text",
            meta: { index: i, char: ch, code: unit, runBits: runBits.length },
        };
        step += 1;

        const direct = DIRECT.has(ch);

        if (direct) {
            if (runBits.length > 0) {
                const encoded = modifiedBase64(runBits);
                output += `+${encoded}-`;
                runBits.length = 0;
                yield {
                    stepNumber: step,
                    entities: row(output, "out"),
                    edges: [],
                    description: `Close the run as "+${encoded}-" before copying a direct character.`,
                    codeLineNumber: 4,
                    layout: "text",
                    meta: { index: i, encoded, runBits: 0 },
                };
                step += 1;
            }

            output += ch;
            const states = new Map<number, EntityState>([[output.length - 1, "comparing"]]);
            yield {
                stepNumber: step,
                entities: row(output, "out", states),
                edges: [],
                description: `"${ch}" is in the direct set, so copy it unchanged.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { index: i, char: ch, outputLength: output.length },
            };
            step += 1;
        } else if (ch === "+") {
            output += "+-";
            yield {
                stepNumber: step,
                entities: row(output, "out"),
                edges: [],
                description: "A literal plus sign is escaped as \"+-\".",
                codeLineNumber: 5,
                layout: "text",
                meta: { index: i, char: ch, outputLength: output.length },
            };
            step += 1;
        } else {
            runBits.push(...unitBits(unit));
            yield {
                stepNumber: step,
                entities: row(output, "out"),
                edges: [],
                description: `"${ch}" is not direct, so append its 16 code-unit bits to the run (${runBits.length} bits).`,
                codeLineNumber: 3,
                layout: "text",
                meta: { index: i, char: ch, code: unit, runBits: runBits.length },
            };
            step += 1;
        }
    }

    if (runBits.length > 0) {
        const encoded = modifiedBase64(runBits);
        output += `+${encoded}-`;
        runBits.length = 0;
        yield {
            stepNumber: step,
            entities: row(output, "out"),
            edges: [],
            description: `Flush the final run as "+${encoded}-".`,
            codeLineNumber: 4,
            layout: "text",
            meta: { encoded, runBits: 0 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: row(output, "out"),
        edges: [],
        description: `Done: the UTF-7 text is "${output}".`,
        codeLineNumber: 6,
        layout: "text",
        meta: { encoded: output, length: output.length },
    };
}

/** The UTF-7 encoding module. */
const module: AlgorithmModule = {
    id: "utf7-encoding",
    name: "UTF-7 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hi ☺ + 世界!" },
    visualType: "text",
    run,
    pseudocode: [
        "start with empty output and an empty base64 run",
        "read the next character",
        "if it is a direct character, flush the run and copy it",
        "otherwise append its 16-bit code unit to the run",
        "flush a run as a plus sign, its base64, and a minus sign",
        "a literal plus sign is written as \"+-\"",
        "done: output the UTF-7 text",
    ],
    education: {
        intuition:
            "UTF-7 is designed for channels that carry ASCII safely. Plain ASCII characters are copied, while anything else is packed into a base64 run delimited by '+' and '-'. The decoder does not need to know how many characters were in the run: it reads base64 symbols until the closing '-' and then turns the bit stream back into UTF-16 code units.",
        invariants: [
            "Every non-direct character is inside some '+' run, and every run ends with '-'.",
            "The bits of a run are exactly the UTF-16 big-endian bits of its characters, in order.",
            "A '+' in the input is always escaped, so it never starts a run by accident.",
        ],
        correctness:
            "Direct characters are copied identically. For a run, concatenating the 16-bit code units gives a bit string that modified base64 encodes six bits at a time, zero-padding only the last group; the decoder reverses the same grouping and reassembles 16-bit units, so every run round-trips. Because the closing '-' marks the end and '+' is escaped, runs cannot be confused with literal text.",
        complexityRationale:
            "Each character is classified once and each of its bits is written to a run once, so the work is linear in the input length. The output and the pending bit buffer each hold at most a constant factor more than the input.",
        uses: [
            "Legacy email headers that must stay ASCII",
            "Configuration files exchanged over 7-bit channels",
            "Teaching shift-based character encodings",
        ],
        references: [
            "Goldsmith and Davis, UTF-7: A Mail-Safe Transformation Format of Unicode, RFC 2152, 1997",
            "The Unicode Standard, Chapter on encoding forms",
        ],
        workedExample:
            "For \"Hi Mom -☺-!\", the space and letters are direct. The smiley U+263A has code-unit bits 0010011000111010, which group as 001001 100011 1010(00) = J j o, so the run is \"+Jjo-\". The following '-' and '!' are direct, giving \"Hi Mom -+Jjo--!\".",
    },
};

export default module;
