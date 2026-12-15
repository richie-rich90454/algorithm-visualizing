/**
 * ebcdic-encoding.ts – EBCDIC Encoding (IBM code page 037)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * EBCDIC is the character set used by IBM mainframes and descended from the
 * punched-card code. Unlike ASCII it leaves gaps in the code space, puts the
 * letters in three non-contiguous runs, and places the digits at 0xF0–0xF9.
 * Code page 037 is the US/Canada variant. Encoding is a table lookup from a
 * character to its byte; decoding is the same table read in reverse. The
 * interesting part is that the table is not an ordering of the alphabet, so a
 * naive "subtract 'A'" conversion is wrong.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n characters
 *   Space: O(1) beyond the output (the table is fixed at 256 entries)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The source text and the hex byte stream share one text row.
 *   - The character or byte being processed is YELLOW (comparing).
 *   - Completed bytes are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - CP037 is a single-byte encoding: one character per byte.
 *   - The table is a bijection on its supported characters.
 *   - Unsupported characters are replaced by the question-mark byte 0x6F.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * CP037 byte to Unicode code point, indexed by byte value.
 * Source: Unicode Consortium CP037.TXT (see the module references).
 */
const CP037 = [
    0x0000, 0x0001, 0x0002, 0x0003, 0x009c, 0x0009, 0x0086, 0x007f,
    0x0097, 0x008d, 0x008e, 0x000b, 0x000c, 0x000d, 0x000e, 0x000f,
    0x0010, 0x0011, 0x0012, 0x0013, 0x009d, 0x0085, 0x0008, 0x0087,
    0x0018, 0x0019, 0x0092, 0x008f, 0x001c, 0x001d, 0x001e, 0x001f,
    0x0080, 0x0081, 0x0082, 0x0083, 0x0084, 0x000a, 0x0017, 0x001b,
    0x0088, 0x0089, 0x008a, 0x008b, 0x008c, 0x0005, 0x0006, 0x0007,
    0x0090, 0x0091, 0x0016, 0x0093, 0x0094, 0x0095, 0x0096, 0x0004,
    0x0098, 0x0099, 0x009a, 0x009b, 0x0014, 0x0015, 0x009e, 0x001a,
    0x0020, 0x00a0, 0x00e2, 0x00e4, 0x00e0, 0x00e1, 0x00e3, 0x00e5,
    0x00e7, 0x00f1, 0x00a2, 0x002e, 0x003c, 0x0028, 0x002b, 0x007c,
    0x0026, 0x00e9, 0x00ea, 0x00eb, 0x00e8, 0x00ed, 0x00ee, 0x00ef,
    0x00ec, 0x00df, 0x0021, 0x0024, 0x002a, 0x0029, 0x003b, 0x00ac,
    0x002d, 0x002f, 0x00c2, 0x00c4, 0x00c0, 0x00c1, 0x00c3, 0x00c5,
    0x00c7, 0x00d1, 0x00a6, 0x002c, 0x0025, 0x005f, 0x003e, 0x003f,
    0x00f8, 0x00c9, 0x00ca, 0x00cb, 0x00c8, 0x00cd, 0x00ce, 0x00cf,
    0x00cc, 0x0060, 0x003a, 0x0023, 0x0040, 0x0027, 0x003d, 0x0022,
    0x00d8, 0x0061, 0x0062, 0x0063, 0x0064, 0x0065, 0x0066, 0x0067,
    0x0068, 0x0069, 0x00ab, 0x00bb, 0x00f0, 0x00fd, 0x00fe, 0x00b1,
    0x00b0, 0x006a, 0x006b, 0x006c, 0x006d, 0x006e, 0x006f, 0x0070,
    0x0071, 0x0072, 0x00aa, 0x00ba, 0x00e6, 0x00b8, 0x00c6, 0x00a4,
    0x00b5, 0x007e, 0x0073, 0x0074, 0x0075, 0x0076, 0x0077, 0x0078,
    0x0079, 0x007a, 0x00a1, 0x00bf, 0x00d0, 0x00dd, 0x00de, 0x00ae,
    0x005e, 0x00a3, 0x00a5, 0x00b7, 0x00a9, 0x00a7, 0x00b6, 0x00bc,
    0x00bd, 0x00be, 0x005b, 0x005d, 0x00af, 0x00a8, 0x00b4, 0x00d7,
    0x007b, 0x0041, 0x0042, 0x0043, 0x0044, 0x0045, 0x0046, 0x0047,
    0x0048, 0x0049, 0x00ad, 0x00f4, 0x00f6, 0x00f2, 0x00f3, 0x00f5,
    0x007d, 0x004a, 0x004b, 0x004c, 0x004d, 0x004e, 0x004f, 0x0050,
    0x0051, 0x0052, 0x00b9, 0x00fb, 0x00fc, 0x00f9, 0x00fa, 0x00ff,
    0x005c, 0x00f7, 0x0053, 0x0054, 0x0055, 0x0056, 0x0057, 0x0058,
    0x0059, 0x005a, 0x00b2, 0x00d4, 0x00d6, 0x00d2, 0x00d3, 0x00d5,
    0x0030, 0x0031, 0x0032, 0x0033, 0x0034, 0x0035, 0x0036, 0x0037,
    0x0038, 0x0039, 0x00b3, 0x00db, 0x00dc, 0x00d9, 0x00da, 0x009f,
];

/** Reverse table: character to its CP037 byte. */
const TO_BYTE = new Map<string, number>();
CP037.forEach((codePoint, byte) => {
    const char = String.fromCodePoint(codePoint);
    if (!TO_BYTE.has(char)) TO_BYTE.set(char, byte);
});

/** The replacement byte for a character CP037 cannot represent. */
const SUBSTITUTE = 0x6f;

/** Format a byte as two uppercase hex digits. */
function hex(byte: number): string {
    return byte.toString(16).toUpperCase().padStart(2, "0");
}

/**
 * Build the character entities for the source text and the byte stream.
 *
 * @param text Source text.
 * @param bytes Bytes produced so far.
 * @param active Index of the character or byte to highlight, or -1.
 */
function view(text: string, bytes: number[], active = -1): VisualEntity[] {
    const hexText = bytes.map(hex).join(" ");
    const display = `${text} => ${hexText}`;
    const byteStart = text.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < text.length) {
            state = index === active ? "comparing" : "sorted";
        } else if (index >= byteStart) {
            const byteIndex = Math.floor((index - byteStart) / 3);
            state = byteIndex === active ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The EBCDIC encoder and decoder generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hello, EBCDIC!";

    let step = 0;
    const bytes: number[] = [];

    yield {
        stepNumber: step,
        entities: view(text, bytes),
        edges: [],
        description: `Encode "${text}" with EBCDIC code page 037.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { text, bytes: [] },
    };
    step += 1;

    for (let i = 0; i < text.length; i += 1) {
        const char = text[i] as string;
        const mapped = TO_BYTE.get(char);
        yield {
            stepNumber: step,
            entities: view(text, bytes, i),
            edges: [],
            description: `Look up "${char}" in the CP037 table: ${mapped === undefined ? "not present" : `0x${hex(mapped)}`}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { text, char, byte: mapped ?? -1 },
        };
        step += 1;

        const byte = mapped ?? SUBSTITUTE;
        bytes.push(byte);
        yield {
            stepNumber: step,
            entities: view(text, bytes, i),
            edges: [],
            description: `Append 0x${hex(byte)}; the stream is ${bytes.length} byte(s).`,
            codeLineNumber: 2,
            layout: "text",
            meta: { text, char, bytes: [...bytes] },
        };
        step += 1;

        if (mapped === undefined) {
            yield {
                stepNumber: step,
                entities: view(text, bytes, i),
                edges: [],
                description: `"${char}" is outside CP037, so the question-mark byte 0x6F stands in.`,
                codeLineNumber: 3,
                layout: "text",
                meta: { text, char, substituted: true },
            };
            step += 1;
        }
    }

    let decoded = "";
    for (let i = 0; i < bytes.length; i += 1) {
        const byte = bytes[i] as number;
        yield {
            stepNumber: step,
            entities: view(`decode ${decoded}`, bytes, i),
            edges: [],
            description: `Take byte ${i + 1}: 0x${hex(byte)}.`,
            codeLineNumber: 4,
            layout: "text",
            meta: { byte, index: i },
        };
        step += 1;

        const char = String.fromCodePoint(CP037[byte] ?? 0);
        yield {
            stepNumber: step,
            entities: view(`decode ${decoded}`, bytes, i),
            edges: [],
            description: `CP037 maps 0x${hex(byte)} to ${JSON.stringify(char)}.`,
            codeLineNumber: 5,
            layout: "text",
            meta: { byte, char },
        };
        step += 1;

        decoded += char;
        yield {
            stepNumber: step,
            entities: view(`decode ${decoded}`, bytes, i),
            edges: [],
            description: `Append ${JSON.stringify(char)}; the decoded text is ${JSON.stringify(decoded)}.`,
            codeLineNumber: 6,
            layout: "text",
            meta: { byte, char, decoded },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: view(text, bytes),
        edges: [],
        description: `${text.length} character(s) became ${bytes.length} EBCDIC byte(s) and decoded back to ${JSON.stringify(decoded)}.`,
        codeLineNumber: 7,
        layout: "text",
        meta: { text, bytes: [...bytes], decoded },
    };
}

/** The EBCDIC module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ebcdic-encoding",
    name: "EBCDIC Encoding (CP037)",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    // Mixed case, punctuation, a space, and an unsupported euro sign cover every branch.
    defaultInput: { text: "Hello, EBCDIC! €" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the CP037 table and the input text",
        "for each character, look up its EBCDIC byte",
        "append the byte to the output",
        "if the character is not in the table, use the question-mark byte",
        "to decode, split the bytes into 8-bit groups",
        "look up each byte in the same table",
        "append the matching character",
        "done: return the bytes and the decoded text",
    ],
    education: {
        intuition:
            "EBCDIC is a code page, not an ordering. The letter A is at 0xC1, the digit 0 is at 0xF0, and the lowercase letters sit in a different run from the uppercase ones. Encoding therefore means looking each character up in a 256-entry table; decoding reads the table backward. The gaps and irregular runs are a legacy of punched-card columns, where each zone and digit punch combination had to map to a byte.",
        invariants: [
            "Every CP037 byte maps to exactly one Unicode code point in the table.",
            "Reversing an encoded byte recovers the original character whenever the character is supported.",
            "The byte stream is exactly as long as the input text.",
        ],
        correctness:
            "The forward map is built from the CP037 table by pairing each byte with its code point, and the reverse map is built by inverting those pairs. For any supported character c with byte b, decoding b returns c, so the round trip is exact. For an unsupported character the encoder substitutes 0x6F, which decodes to '?', so the output is still a valid EBCDIC string and the substitution is visible.",
        complexityRationale:
            "Each character performs one hash lookup and appends one byte, and each byte performs one array lookup. The table is a fixed 256 entries regardless of input size, so extra space is constant and time is linear in the text length.",
        uses: [
            "Reading legacy mainframe data sets and copybooks",
            "Interfacing with IBM z/OS batch and CICS systems",
            "Parsing EBCDIC-encoded flat files and VSAM exports",
        ],
        references: [
            "Unicode Consortium, CP037.TXT: cp037_IBMUSCanada to Unicode table",
            "IBM, Enterprise COBOL for z/OS Language Reference (character sets)",
            "Pike & Ritchie, The Practice of Programming, Section 2.4 (character sets)",
        ],
        workedExample:
            'For "A0 ": A is 0xC1, 0 is 0xF0, and the space is 0x40, so the byte stream is C1 F0 40 and decoding it returns "A0 ".',
    },
};

export default module;
