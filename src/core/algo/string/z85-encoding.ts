/**
 * z85-encoding.ts – Z85 Encoding (ZeroMQ Base85)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Z85 packs four input bytes into five printable symbols. Each group of four
 * bytes is read as one big-endian 32-bit number, and that number is written in
 * base 85 using a fixed 85-character alphabet. Because 85^5 is just larger than
 * 2^32, every 32-bit value fits in exactly five symbols. ZeroMQ uses this to
 * carry binary frames inside text protocols such as its configuration strings.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each byte is consumed once and each group does five divisions
 *   Space: O(n) for the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input text is shown before the arrow.
 *   - The growing Z85 output is shown after the arrow.
 *   - Newly emitted symbols are YELLOW (comparing); older ones are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The alphabet order is part of the format; changing it breaks decoding.
 *   - A trailing partial group is padded with zero bytes, which is a
 *     visualization convenience because Z85 proper requires a multiple of 4.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** The ZeroMQ Z85 alphabet, in its specified order. */
const ALPHABET =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#";

/**
 * Build the frame entities for the input and the output produced so far.
 *
 * @param text The original input text.
 * @param output The Z85 text produced so far.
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
            // activeFrom is an index into the output, not the display string.
            const isNew = activeFrom >= 0 && index - outputStart >= activeFrom;
            state = isNew ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * Write a 32-bit value as five base-85 digits, most significant first.
 *
 * @param value The unsigned 32-bit group value.
 * @returns Exactly five symbols from the Z85 alphabet.
 */
function toZ85(value: number): string {
    let remaining = value >>> 0;
    let digits = "";
    for (let i = 0; i < 5; i += 1) {
        digits = ALPHABET.charAt(remaining % 85) + digits;
        remaining = Math.floor(remaining / 85);
    }
    return digits;
}

/**
 * The Z85 encoder generator.
 *
 * @param input `{ text }` or `{ bytes }` for an exact byte sequence.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; bytes?: number[] } | null) ?? {};
    const hasBytes = Array.isArray(task.bytes);
    const text =
        typeof task.text === "string"
            ? task.text
            : hasBytes
              ? `[${task.bytes?.length ?? 0} bytes]`
              : "ZeroMQ";
    const bytes = hasBytes ? Uint8Array.from(task.bytes ?? []) : new TextEncoder().encode(text);

    let output = "";
    let step = 0;

    // Frame 0: the input with an empty output.
    yield {
        stepNumber: step,
        entities: makeView(text, output),
        edges: [],
        description: `Encoding "${text}" as Z85.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { bytes: 0, groups: 0, output },
    };
    step += 1;

    for (let offset = 0; offset < bytes.length; offset += 4) {
        const remaining = bytes.length - offset;
        let value = 0;
        for (let i = 0; i < 4; i += 1) {
            const byte = offset + i < bytes.length ? (bytes[offset + i] ?? 0) : 0;
            value = ((value << 8) | byte) >>> 0;
        }

        yield {
            stepNumber: step,
            entities: makeView(text, output),
            edges: [],
            description: `Loaded ${Math.min(4, remaining)} byte(s) into a 32-bit group.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { bytes: Math.min(offset + 4, bytes.length), groups: offset / 4, output },
        };
        step += 1;

        if (remaining < 4) {
            yield {
                stepNumber: step,
                entities: makeView(text, output),
                edges: [],
                description: `Padded the last group with ${4 - remaining} zero byte(s).`,
                codeLineNumber: 2,
                layout: "text",
                meta: { bytes: bytes.length, groups: offset / 4, output },
            };
            step += 1;
        }

        const digits = toZ85(value);

        yield {
            stepNumber: step,
            entities: makeView(text, output),
            edges: [],
            description: `Split ${value} into the five base-85 digits "${digits}".`,
            codeLineNumber: 3,
            layout: "text",
            meta: { bytes: bytes.length, groups: offset / 4, value, digits, output },
        };
        step += 1;

        output += digits;

        yield {
            stepNumber: step,
            entities: makeView(text, output, output.length - 5),
            edges: [],
            description: `Appended "${digits}" – output is now ${output.length} symbols.`,
            codeLineNumber: 4,
            layout: "text",
            meta: { bytes: bytes.length, groups: offset / 4 + 1, output },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeView(text, output),
        edges: [],
        description: `Z85 of "${text}" is "${output}".`,
        codeLineNumber: 5,
        layout: "text",
        meta: { bytes: bytes.length, groups: Math.ceil(bytes.length / 4), output },
    };
}

/** The Z85 module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat every four bytes as one big number, then write that number in base 85. Five base-85 digits always fit a 32-bit number, so the text grows by five symbols for every four bytes of input.",
        invariants: [
            "After each group, the output is the base-85 form of the groups consumed so far.",
            "Every group value is below 2^32, which is below 85^5, so five digits always suffice.",
        ],
        correctness:
            "Reading four bytes big-endian gives a unique value in [0, 2^32). Base-85 representation is unique for values below 85^5, and 85^5 exceeds 2^32, so the five digits recover the value exactly. Since the alphabet maps digits to symbols one-to-one, concatenating the groups is reversible, with the padding zeros only affecting the final group.",
        complexityRationale:
            "Each input byte is shifted into a group once, and each group performs exactly five divisions by 85. The output has 5/4 symbols per byte, so both time and output size are linear in the input length.",
        uses: [
            "Embedding binary data in ZeroMQ configuration strings",
            "Text-safe transport of binary payloads",
            "Compact identifiers where a fixed printable alphabet is required",
        ],
        references: [
            "ZeroMQ RFC 32: Z85 – ZeroMQ Base-85 Encoding",
            "Josefsson, RFC 1924: A Compact Representation of IPv6 Addresses (base85 idea)",
        ],
        workedExample:
            'For "ZeroMQ" the first four bytes are 5A 65 72 6F, which form 1517503087. Dividing by 85 repeatedly gives the digits 29, 6, 0, 2, 42, which spell "t602q"; the remaining two bytes are padded with zeros and encoded as "o&g(<", so the full output is "t602qo&g(<".',
    },
    id: "z85-encoding",
    name: "Z85 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Six bytes leave a two-byte remainder, so the padding frame is shown.
    defaultInput: { text: "ZeroMQ" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the input text and an empty output",
        "take up to four remaining bytes as a big-endian 32-bit value",
        "if fewer than four bytes remain, pad the value with zero bytes",
        "split the value into five base-85 digits, most significant first",
        "append the five digits to the output",
        "done: return the Z85 text",
    ],
};

export default module;
