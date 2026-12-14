/**
 * base45-encoding.ts – Base45 Encoding (RFC 9285)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Base45 packs two bytes, a 16-bit value below 65536, into three symbols of a
 * 45-character alphabet: the value is written in base 45 as least significant
 * symbol first. A single trailing byte fits in two symbols because it is below
 * 256. The alphabet is the digits, uppercase letters, a space, and a handful of
 * punctuation marks, which keeps the text compact inside QR codes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each input byte is consumed once
 *   Space: O(n) for the encoded text
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input text is shown before the arrow.
 *   - The growing Base45 output is shown after the arrow.
 *   - Newly emitted symbols are YELLOW (comparing); older ones are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The RFC 9285 Base45 alphabet. */
const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

/** Encode bytes as Base45 text. */
export function encodeBase45(bytes: number[]): string {
    let output = "";
    let i = 0;
    for (; i + 1 < bytes.length; i += 2) {
        const value = (bytes[i] as number) * 256 + (bytes[i + 1] as number);
        output += ALPHABET.charAt(value % 45);
        output += ALPHABET.charAt(Math.floor(value / 45) % 45);
        output += ALPHABET.charAt(Math.floor(value / 2025));
    }
    if (i < bytes.length) {
        const value = bytes[i] as number;
        output += ALPHABET.charAt(value % 45);
        output += ALPHABET.charAt(Math.floor(value / 45));
    }
    return output;
}

/** Decode Base45 text back into bytes, stopping at the first invalid group. */
export function decodeBase45(text: string): number[] {
    const output: number[] = [];
    let i = 0;
    for (; i + 2 < text.length; i += 3) {
        const c0 = ALPHABET.indexOf(text.charAt(i));
        const c1 = ALPHABET.indexOf(text.charAt(i + 1));
        const c2 = ALPHABET.indexOf(text.charAt(i + 2));
        if (c0 < 0 || c1 < 0 || c2 < 0) break;
        const value = c0 + c1 * 45 + c2 * 2025;
        if (value > 0xffff) break;
        output.push(value >> 8, value & 0xff);
    }
    if (i + 1 < text.length) {
        const c0 = ALPHABET.indexOf(text.charAt(i));
        const c1 = ALPHABET.indexOf(text.charAt(i + 1));
        if (c0 >= 0 && c1 >= 0) {
            const value = c0 + c1 * 45;
            if (value <= 0xff) output.push(value);
        }
    }
    return output;
}

function textEntities(text: string, output: string, activeFrom = -1): VisualEntity[] {
    const display = `${text} => ${output}`;
    const outputStart = text.length + 4;
    return [...display].map((ch, index) => {
        let state: EntityState = "idle";
        if (index >= outputStart) {
            state = activeFrom >= 0 && index >= activeFrom ? "comparing" : "sorted";
        }
        return {
            id: `char-${index}`,
            type: "character" as const,
            label: ch,
            value: ch,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes)
        ? task.bytes.map((b) => b & 0xff).slice(0, 24)
        : [...(typeof task.text === "string" ? task.text : "Hello")].map(
              (ch) => ch.charCodeAt(0) & 0xff,
          );
    const text = bytes.map((b) => String.fromCharCode(b)).join("");
    const encoded = encodeBase45(bytes);
    const decoded = decodeBase45(encoded);
    const roundTrip = decoded.join(",") === bytes.join(",");

    let step = 0;
    let output = "";
    const frame = (description: string, line: number, activeFrom = -1): VisualFrame => ({
        stepNumber: step++,
        entities: textEntities(text, output, activeFrom),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { bytes: bytes.length, symbols: output.length, output, roundTrip },
    });

    yield frame(`Read ${bytes.length} byte(s) from "${text}".`, 0);
    let i = 0;
    for (; i + 1 < bytes.length; i += 2) {
        const b0 = bytes[i] as number;
        const b1 = bytes[i + 1] as number;
        const value = b0 * 256 + b1;
        yield frame(`Take bytes ${b0} and ${b1}; form ${b0} · 256 + ${b1} = ${value}.`, 1);
        const before = output.length;
        output += ALPHABET.charAt(value % 45);
        output += ALPHABET.charAt(Math.floor(value / 45) % 45);
        output += ALPHABET.charAt(Math.floor(value / 2025));
        yield frame(
            `${value} = ${Math.floor(value / 2025)} · 2025 + ${Math.floor(value / 45) % 45} · 45 + ${value % 45}; emit three symbols.`,
            2,
            before,
        );
    }
    if (i < bytes.length) {
        const value = bytes[i] as number;
        const before = output.length;
        output += ALPHABET.charAt(value % 45);
        output += ALPHABET.charAt(Math.floor(value / 45));
        yield frame(
            `One byte ${value} remains; emit two symbols for ${value} in base 45.`,
            3,
            before,
        );
    }
    yield frame(
        `Decode the ${encoded.length} symbols back to ${decoded.length} byte(s); the round trip matches: ${roundTrip}.`,
        4,
    );
    yield frame(`Base45 of "${text}" is "${encoded}".`, 5);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Base45 writes each pair of bytes as a three-digit number in base 45, least significant digit first. Because 45 cubed is larger than 65536, every 16-bit pair fits in three symbols, and a lone byte fits in two. The alphabet is chosen from characters that survive QR code encodings, so the result stays short and scannable.",
        invariants: [
            "Every complete group of three symbols decodes to a value below 65536, which is exactly one byte pair.",
            "A final group of two symbols decodes to a value below 256, which is exactly one byte.",
            "The concatenation of the decoded groups equals the original byte sequence.",
        ],
        correctness:
            "Each byte pair is the unique 16-bit value b0 · 256 + b1. Writing that value in base 45 and reading the digits back computes the same value, and splitting it into a high and low byte returns b0 and b1. A single byte is below 256, so two base-45 digits suffice and decode to it directly. Because every group is independent, the whole text decodes to the whole input.",
        complexityRationale:
            "Encoding and decoding each process a constant number of symbols per byte, so the time is linear. The output text holds about one and a half symbols per input byte, which is also linear space.",
        uses: [
            "Compact payloads inside QR codes, such as the EU Digital COVID Certificate",
            "Machine-readable text that avoids lowercase letters",
            "Encoding short binary blobs where case folding may occur",
        ],
        references: [
            "Fältström, Ljunggren, and Gulik, RFC 9285: The Base45 Data Encoding, 2022",
            "Josefsson, RFC 4648: The Base16, Base32, and Base64 Data Encodings, 2006",
        ],
        workedExample:
            "The bytes 72 and 105 form 72 · 256 + 105 = 18537. In base 45 that is 18537 = 9 · 2025 + 6 · 45 + 42, so the symbols are index 42, then 6, then 9, which are '.' '6' '9'. Decoding '.' '6' '9' gives 42 + 6 · 45 + 9 · 2025 = 18537, and splitting it yields 72 and 105 again.",
    },
    id: "base45-encoding",
    name: "Base45 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hello" },
    visualType: "text",
    run,
    pseudocode: [
        "read the input bytes",
        "for each pair of bytes form the 16-bit value v = b0 · 256 + b1",
        "emit v mod 45, then (v div 45) mod 45, then v div 2025",
        "for a trailing single byte emit b mod 45 and b div 45",
        "decode each triple as c0 + c1 · 45 + c2 · 2025 and split it into two bytes",
        "done: return the Base45 text and the decoded bytes",
    ],
};

export default module;
