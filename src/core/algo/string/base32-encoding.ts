/**
 * base32-encoding.ts – Base32 Encoding (RFC 4648)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Base32 packs every five bits of the input into one symbol drawn from the
 * 32-character alphabet A-Z followed by 2-7. Because five bits do not divide
 * evenly into eight-bit bytes, a bit buffer carries the leftover bits from one
 * byte to the next. The final group is padded with zero bits and '=' symbols
 * so the output length is a multiple of eight.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each input bit is consumed once
 *   Space: O(n) for the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input text is shown before the arrow.
 *   - The growing Base32 output is shown after the arrow.
 *   - Newly emitted symbols are YELLOW (comparing); older ones are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The five-bit grouping is the heart to teach.
 *   - The alphabet avoids visually similar characters, which is why it is used
 *     in case-insensitive identifiers and some authentication secrets.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** The RFC 4648 Base32 alphabet. */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/**
 * Build the frame entities for the input and the output produced so far.
 *
 * @param text The original input text.
 * @param output The Base32 text produced so far.
 * @param activeFrom First output index to paint as newly emitted, or -1.
 * @returns Character entities for the text layout.
 */
function makeView(text: string, output: string, activeFrom = -1): VisualEntity[] {
    const display = `${text} => ${output}`;
    const outputStart = text.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= outputStart) {
            const isNew = activeFrom >= 0 && index >= activeFrom;
            state = isNew ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The Base32 encoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Base32";
    const bytes = new TextEncoder().encode(text);

    let output = "";
    let buffer = 0;
    let bits = 0;
    let step = 0;

    // Frame 0: the input with an empty output.
    yield {
        stepNumber: step,
        entities: makeView(text, output),
        edges: [],
        description: `Encoding "${text}" as Base32.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { bytes: 0, symbols: 0, output },
    };
    step += 1;

    for (let i = 0; i < bytes.length; i += 1) {
        // Pull one byte into the bit buffer.
        buffer = (buffer << 8) | (bytes[i] ?? 0);
        bits += 8;

        yield {
            stepNumber: step,
            entities: makeView(text, output),
            edges: [],
            description: `Loaded byte ${i + 1} of ${bytes.length}; ${bits} bits buffered.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { bytes: i + 1, symbols: output.length, output },
        };
        step += 1;

        // Drain every complete five-bit group.
        while (bits >= 5) {
            const value = (buffer >>> (bits - 5)) & 31;
            bits -= 5;
            output += ALPHABET.charAt(value);

            yield {
                stepNumber: step,
                entities: makeView(text, output, output.length - 1),
                edges: [],
                description: `Emitted "${ALPHABET.charAt(value)}" for the 5-bit value ${value}.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { bytes: i + 1, symbols: output.length, output },
            };
            step += 1;
        }
    }

    // Pad the final partial group.
    if (bits > 0) {
        const value = (buffer << (5 - bits)) & 31;
        output += ALPHABET.charAt(value);
        while (output.length % 8 !== 0) {
            output += "=";
        }

        yield {
            stepNumber: step,
            entities: makeView(text, output, output.length - 1),
            edges: [],
            description: `Padded the last group with zeros and '=' – output is now ${output.length} symbols.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { bytes: bytes.length, symbols: output.length, output },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeView(text, output),
        edges: [],
        description: `Base32 of "${text}" is "${output}".`,
        codeLineNumber: 4,
        layout: "text",
        meta: { bytes: bytes.length, symbols: output.length, output },
    };
}

/** The Base32 module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition: "Base32 regroups the input bits into blocks of five and maps each block to one of 32 printable symbols. A small buffer carries leftover bits between bytes, and the last block is padded so the output has a whole number of eight-symbol groups.",
        invariants: [
            "After each step, output plus the buffered bits represents exactly the input bytes consumed.",
            "The buffer always holds fewer than five bits between symbols.",
        ],
        correctness: "Every input bit is appended to the buffer once and removed in five-bit groups, so concatenating the five-bit values reproduces the input bit string, with zeros appended only at the end. Mapping each value through the 32-symbol alphabet is therefore reversible, and the '=' padding records how many bits were meaningful.",
        complexityRationale: "Each byte is shifted in once and each output symbol removes five bits, so the total work is linear in the input length. The output itself is linear in the input, which dominates the constant-size buffer.",
        uses: [
            "Case-insensitive identifiers and short secrets",
            "Encoding binary data in text-only transports",
            "Human-transcribable keys where 0/O and 1/I must be avoided",
        ],
        references: [
            "Josefsson, RFC 4648: The Base16, Base32, and Base64 Data Encodings, 2006",
            "Pressman, Software Engineering: A Practitioner's Approach (encoding examples)",
        ],
        workedExample: "For \"Base32\", the bytes are grouped into five-bit values that map to I, J, Q, X, G, Z, J, Q, and a final padded group, giving \"IJQXGZJQ\" after padding to eight symbols.",
    },
    id: "base32-encoding",
    name: "Base32 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Six bytes leave a three-bit remainder, so the padding frame is shown.
    defaultInput: { text: "Base32" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the input text, an empty bit buffer, and an empty output",
        "append the next byte's eight bits to the buffer",
        "while the buffer holds at least five bits, take them and emit one Base32 symbol",
        "pad the final symbol with zero bits and '=' to a multiple of eight symbols",
        "done: return the Base32 text",
    ],
};

export default module;
