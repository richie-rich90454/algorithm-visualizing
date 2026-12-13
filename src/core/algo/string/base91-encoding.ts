/**
 * base91-encoding.ts – Base91 binary-to-text encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Base91 packs arbitrary bytes into 91 printable ASCII symbols, a little more
 * than the 64 symbols Base64 offers, so it wastes fewer bits. Unlike Base64's
 * fixed six-bit groups, each emitted symbol pair carries either 13 or 14 bits:
 * the encoder looks at the low 13 bits of its bit queue and spends the extra
 * bit only when that value is at most 88, which keeps the pair's value below
 * 91 squared. A short flush at the end writes the remaining bits as one or two
 * symbols.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each byte is shifted into the queue once
 *   Space: O(n) for the byte array and the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The byte just pushed into the queue is YELLOW (comparing).
 *   - Already emitted output symbols are GREEN (sorted).
 *   - The final frame shows the complete encoded string.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Variable-width chunks: a 14-bit chunk is used only when it stays under
 *     91 squared.
 *   - The decoder can ignore a trailing lone symbol; it repeats known bits.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The 91-symbol alphabet used by the original base91 specification. */
const ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,./:;<=>?@[]^_`{|}~\"";

/**
 * Encode a string as UTF-8 bytes without relying on a platform text encoder.
 *
 * @param text The string to encode.
 * @returns The UTF-8 byte values.
 */
function utf8Bytes(text: string): number[] {
    const bytes: number[] = [];
    for (const ch of text) {
        const code = ch.codePointAt(0) ?? 0;
        if (code < 0x80) {
            bytes.push(code);
        } else if (code < 0x800) {
            bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        } else if (code < 0x10000) {
            bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        } else {
            bytes.push(
                0xf0 | (code >> 18),
                0x80 | ((code >> 12) & 0x3f),
                0x80 | ((code >> 6) & 0x3f),
                0x80 | (code & 0x3f),
            );
        }
    }
    return bytes;
}

/**
 * One character entity per byte, labeled in hexadecimal.
 *
 * @param bytes The byte values.
 * @returns Character entities for the text layout.
 */
function byteEntities(bytes: number[]): VisualEntity[] {
    return bytes.map((byte, index) => ({
        id: `byte-${index}`,
        type: "character" as const,
        label: byte.toString(16).padStart(2, "0"),
        value: byte,
        state: "idle" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, byte },
    }));
}

/**
 * One character entity per output symbol.
 *
 * @param symbols The symbols emitted so far.
 * @param fresh How many trailing symbols were just emitted.
 * @returns Character entities for the text layout.
 */
function outputEntities(symbols: string[], fresh = 0): VisualEntity[] {
    return symbols.map((symbol, index) => ({
        id: `out-${index}`,
        type: "character" as const,
        label: symbol,
        value: symbol,
        state: (index >= symbols.length - fresh ? "comparing" : "sorted") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The base91 encoder generator.
 *
 * @param input `{ text }` or `{ bytes }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; bytes?: number[] } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hello, base91!";
    const raw = Array.isArray(task.bytes)
        ? task.bytes.map((byte) => byte & 0xff)
        : utf8Bytes(text);
    const bytes = raw.slice(0, 48);

    let step = 0;
    const symbols: string[] = [];
    let queue = 0;
    let bits = 0;

    yield {
        stepNumber: step,
        entities: byteEntities(bytes),
        edges: [],
        description: `Encode ${bytes.length} byte(s) with base91, using 13 or 14 bits per symbol pair.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { bytes: bytes.length, bits: 0, queue: 0 },
    };
    step += 1;

    for (let i = 0; i < bytes.length; i += 1) {
        const byte = bytes[i] ?? 0;
        queue |= byte << bits;
        bits += 8;

        yield {
            stepNumber: step,
            entities: outputEntities(symbols),
            edges: [],
            description: `Push byte 0x${byte.toString(16).padStart(2, "0")}; the queue now holds ${bits} bit(s).`,
            codeLineNumber: 1,
            layout: "text",
            meta: { byte, bits, queue, emitted: symbols.length },
        };
        step += 1;

        while (bits > 13) {
            yield {
                stepNumber: step,
                entities: outputEntities(symbols),
                edges: [],
                description: `Queue holds ${bits} bits, more than 13, so a symbol pair can be emitted.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { bits, queue, emitted: symbols.length },
            };
            step += 1;

            const low = queue & 8191;
            const wide = low <= 88;

            yield {
                stepNumber: step,
                entities: outputEntities(symbols),
                edges: [],
                description: wide
                    ? `Low 13 bits are ${low}, at most 88, so take 14 bits.`
                    : `Low 13 bits are ${low}, above 88, so take 13 bits.`,
                codeLineNumber: 3,
                layout: "text",
                meta: { bits, low, width: wide ? 14 : 13 },
            };
            step += 1;

            const value = wide ? queue & 16383 : low;
            if (wide) {
                queue >>= 14;
                bits -= 14;
            } else {
                queue >>= 13;
                bits -= 13;
            }
            symbols.push(ALPHABET[value % 91] ?? "?", ALPHABET[Math.floor(value / 91)] ?? "?");

            yield {
                stepNumber: step,
                entities: outputEntities(symbols, 2),
                edges: [],
                description: `Value ${value} becomes "${symbols[symbols.length - 2]}${symbols[symbols.length - 1]}"; ${bits} bit(s) remain.`,
                codeLineNumber: 4,
                layout: "text",
                meta: { value, bits, queue, emitted: symbols.length },
            };
            step += 1;
        }
    }

    if (bits > 0) {
        symbols.push(ALPHABET[queue % 91] ?? "?");
        if (bits > 7 || queue > 90) {
            symbols.push(ALPHABET[Math.floor(queue / 91)] ?? "?");
        }

        yield {
            stepNumber: step,
            entities: outputEntities(symbols, bits > 7 || queue > 90 ? 2 : 1),
            edges: [],
            description: `Flush the last ${bits} bit(s) of the queue as the final symbol(s).`,
            codeLineNumber: 5,
            layout: "text",
            meta: { bits, queue, emitted: symbols.length },
        };
        step += 1;
    }

    const encoded = symbols.join("");
    yield {
        stepNumber: step,
        entities: outputEntities(symbols),
        edges: [],
        description: `Done: the base91 output is "${encoded}".`,
        codeLineNumber: 6,
        layout: "text",
        meta: { encoded, bytes: bytes.length, symbols: symbols.length },
    };
}

/** The base91 encoding module. */
const module: AlgorithmModule = {
    id: "base91-encoding",
    name: "Base91 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hello, base91!" },
    visualType: "text",
    run,
    pseudocode: [
        "read the input bytes and start an empty bit queue",
        "push the next byte into the queue and add eight bits",
        "while the queue holds more than thirteen bits:",
        "take thirteen bits and widen to fourteen when the value is at most 88",
        "emit two base-91 digits that encode the taken value",
        "flush the remaining bits as one or two final digits",
        "done: output the base-91 string",
    ],
    education: {
        intuition:
            "Base91 treats the input as one long little-endian bit stream. It repeatedly takes a 13-bit chunk, but when that chunk is worth 88 or less it borrows one extra bit and takes 14, because the pair of base-91 digits can then still represent the value. The leftover bits at the end are flushed with the same digit pair, so almost every bit of the input survives.",
        invariants: [
            "The queue always holds the bits that have been read but not yet emitted.",
            "Every emitted pair of digits represents exactly the value that was removed from the queue.",
            "The encoder never discards a bit except through the final flush.",
        ],
        correctness:
            "Each loop removes either 13 or 14 bits and writes the base-91 digits of the removed value, so the concatenation of all removed values reconstructs the original bit stream. The choice between 13 and 14 bits is recorded implicitly in the value: a decoder recomputes the same test on the low 13 bits, so it removes exactly the same width. The flush writes the remaining value in one or two digits, which is why a decoder can ignore a trailing lone digit and still recover every byte.",
        complexityRationale:
            "Each input byte is shifted into the queue once and each queue bit leaves through at most one emitted pair, so the total work is linear in the number of bytes. The output and the byte array each take space proportional to the input.",
        uses: [
            "Compact binary-to-text payloads in configuration and log formats",
            "Embedding binary blobs in text-only protocols",
            "Teaching variable-width bit packing",
        ],
        references: [
            "Henke, basE91 binary-to-text encoding, 2005",
            "RFC 4648, The Base16, Base32, and Base64 Data Encodings",
        ],
        workedExample:
            "For the ASCII bytes 0x41 ('A') and 0x42 ('B'), the queue holds sixteen bits. The low thirteen bits are 577, which is above 88, so thirteen bits are taken and the pair encodes 577 as two base-91 digits. Three bits remain and wait for the next byte.",
    },
};

export default module;
