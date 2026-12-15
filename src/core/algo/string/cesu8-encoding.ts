/**
 * cesu8-encoding.ts – CESU-8 Encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CESU-8 is the Compatibility Encoding Scheme for UTF-16. It works like UTF-8
 * except that it encodes one UTF-16 code unit at a time instead of one Unicode
 * code point. A character above U+FFFF is stored as a surrogate pair, and each
 * surrogate is encoded separately as a three-byte sequence. For every code unit
 * below U+800 the bytes are identical to UTF-8, so the two encodings differ only
 * in how supplementary characters are written.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each UTF-16 code unit is inspected once
 *   Space: O(n) for the byte list and the display string
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input text is shown before the arrow.
 *   - The bytes produced so far are shown as two-digit hexadecimal after it.
 *   - Newly appended bytes are YELLOW (comparing); older ones are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A surrogate code unit is a legal input here, unlike in strict UTF-8.
 *   - CESU-8 is not valid UTF-8 for supplementary characters, which is why it
 *     is deprecated for interchange and kept only for compatibility.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Format a byte list as space-separated two-digit hexadecimal.
 *
 * @param bytes The bytes produced so far.
 * @returns The hexadecimal display string.
 */
function toHex(bytes: number[]): string {
    return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join(" ");
}

/**
 * Build the frame entities for the input and the bytes produced so far.
 *
 * @param text The original input text.
 * @param bytes The CESU-8 bytes produced so far.
 * @param activeFrom First byte index to paint as newly emitted, or -1.
 * @returns Character entities for the text layout.
 */
function makeView(text: string, bytes: number[], activeFrom = -1): VisualEntity[] {
    const hex = toHex(bytes);
    const display = `${text} => ${hex}`;
    const outputStart = text.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= outputStart) {
            // Each byte occupies three characters: two hex digits and a space.
            const byteIndex = Math.floor((index - outputStart) / 3);
            const isNew = activeFrom >= 0 && byteIndex >= activeFrom;
            state = isNew ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The CESU-8 encoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Aé😀";

    const bytes: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeView(text, bytes),
        edges: [],
        description: `Encoding "${text}" as CESU-8, one UTF-16 code unit at a time.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { codeUnits: 0, bytes: 0, hex: "" },
    };
    step += 1;

    for (let i = 0; i < text.length; i += 1) {
        const unit = text.charCodeAt(i);
        const before = bytes.length;

        yield {
            stepNumber: step,
            entities: makeView(text, bytes),
            edges: [],
            description: `Read code unit ${i + 1}: U+${unit.toString(16).toUpperCase().padStart(4, "0")}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { codeUnits: i + 1, bytes: bytes.length, hex: toHex(bytes) },
        };
        step += 1;

        if (unit < 0x80) {
            bytes.push(unit);
            yield {
                stepNumber: step,
                entities: makeView(text, bytes, before),
                edges: [],
                description: `U+${unit.toString(16).toUpperCase().padStart(4, "0")} is below 0x80, so it becomes one byte.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { codeUnits: i + 1, bytes: bytes.length, hex: toHex(bytes) },
            };
            step += 1;
        } else if (unit < 0x800) {
            bytes.push(0xc0 | (unit >> 6), 0x80 | (unit & 0x3f));
            yield {
                stepNumber: step,
                entities: makeView(text, bytes, before),
                edges: [],
                description: `U+${unit.toString(16).toUpperCase().padStart(4, "0")} is below 0x800, so it becomes two bytes.`,
                codeLineNumber: 3,
                layout: "text",
                meta: { codeUnits: i + 1, bytes: bytes.length, hex: toHex(bytes) },
            };
            step += 1;
        } else {
            bytes.push(0xe0 | (unit >> 12), 0x80 | ((unit >> 6) & 0x3f), 0x80 | (unit & 0x3f));
            yield {
                stepNumber: step,
                entities: makeView(text, bytes, before),
                edges: [],
                description: `U+${unit.toString(16).toUpperCase().padStart(4, "0")} is a surrogate or larger unit, so it becomes three bytes.`,
                codeLineNumber: 4,
                layout: "text",
                meta: { codeUnits: i + 1, bytes: bytes.length, hex: toHex(bytes) },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeView(text, bytes, before),
            edges: [],
            description: `Appended ${bytes.length - before} byte(s) – ${bytes.length} in total.`,
            codeLineNumber: 5,
            layout: "text",
            meta: { codeUnits: i + 1, bytes: bytes.length, hex: toHex(bytes) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeView(text, bytes),
        edges: [],
        description: `CESU-8 of "${text}" is ${toHex(bytes)}.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { codeUnits: text.length, bytes: bytes.length, hex: toHex(bytes) },
    };
}

/** The CESU-8 module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition: "UTF-16 already splits text into 16-bit code units. CESU-8 simply applies the UTF-8 byte pattern to each unit on its own, so a supplementary character becomes two three-byte sequences instead of one four-byte sequence.",
        invariants: [
            "After each unit, the bytes emitted decode back to exactly the code units seen so far.",
            "Every surrogate code unit is encoded as a three-byte sequence, just like any other unit in 0x800..0xFFFF.",
        ],
        correctness: "For a unit below 0x80, 0x800, or 0x10000 the standard UTF-8 bit patterns cover the range exactly, and the decoder can invert them from the leading byte. Because surrogates lie in 0xD800..0xDFFF, they fall in the three-byte range and are encoded without any special case. Concatenating the per-unit encodings therefore reproduces the original UTF-16 sequence.",
        complexityRationale: "Each code unit is read once and produces at most three bytes, so both the work and the output are proportional to the string length. Formatting the hexadecimal display is linear in the bytes emitted so far.",
        uses: [
            "Reading legacy databases that stored supplementary characters as surrogate pairs",
            "Interoperating with systems built around UTF-16 code units",
            "Diagnosing why an emoji takes six bytes in an old export",
        ],
        references: [
            "McGowan, CESU-8: The Compatibility Encoding Scheme for UTF-16, 2000",
            "The Unicode Consortium, The Unicode Standard, Chapter 3 (encoding forms)",
        ],
        workedExample: "For \"A\", the unit U+0041 is below 0x80 and becomes 41. For \"é\", U+00E9 is below 0x800 and becomes C3 A9. For \"😀\", U+1F600 is the surrogate pair D83D DE00, and each surrogate becomes three bytes: ED A0 BD ED B8 80.",
    },
    id: "cesu8-encoding",
    name: "CESU-8 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Mixes one-, two-, and three-byte units, including a surrogate pair.
    defaultInput: { text: "Aé😀" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the input text and an empty byte list",
        "take the next UTF-16 code unit",
        "if it is below 0x80, it becomes one byte",
        "otherwise, if it is below 0x800, it becomes two bytes",
        "otherwise it becomes three bytes",
        "append those bytes to the output",
        "done: return the CESU-8 bytes",
    ],
};

export default module;
