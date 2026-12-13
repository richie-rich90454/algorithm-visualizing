/**
 * lsb-steganography.ts - Least Significant Bit Steganography
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Steganography hides the existence of a message rather than scrambling it.
 * The simplest carrier is a byte array, such as pixels of an image: each byte
 * has a least significant bit that a viewer cannot see change. This module
 * writes the bits of an ASCII message into those low bits, one bit per cover
 * byte, and then reads them back to prove the round trip. The high seven bits
 * of every cover byte are preserved exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n message bits
 *   Space: O(c) for a cover of c bytes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per cover byte shows its current numeric value.
 *   - Bytes rewritten for the current character are yellow.
 *   - Every byte that has been changed so far is green in the final frame.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_COVER = [
    137, 42, 201, 7, 88, 163, 19, 224, 56, 101, 178, 33,
    250, 12, 77, 190, 5, 144, 68, 219, 31, 96, 172, 250,
];

/** Clamp a loose input value into a byte. */
function toByte(value: unknown): number {
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.min(255, Math.max(0, Math.round(number)));
}

/** Expand text into bits, most significant bit of each character first. */
function textToBits(text: string): number[] {
    const bits: number[] = [];
    for (const ch of text) {
        const code = ch.charCodeAt(0) & 0xff;
        for (let b = 7; b >= 0; b -= 1) {
            bits.push((code >> b) & 1);
        }
    }
    return bits;
}

/** Read bits back into text, eight bits per character. */
function bitsToText(bits: number[]): string {
    let text = "";
    for (let i = 0; i + 8 <= bits.length; i += 8) {
        let code = 0;
        for (let b = 0; b < 8; b += 1) {
            code = (code << 1) | (bits[i + b] ?? 0);
        }
        text += String.fromCharCode(code);
    }
    return text;
}

/** Bars for the cover bytes with the current role encoded in the state. */
function makeBars(
    cover: number[],
    changed: Set<number>,
    active: Set<number>,
    finalState: boolean,
): VisualEntity[] {
    return cover.map((value, index) => {
        let state: EntityState = "idle";
        if (finalState) {
            state = changed.has(index) ? "sorted" : "idle";
        } else if (active.has(index)) {
            state = "comparing";
        } else if (changed.has(index)) {
            state = "sorted";
        }
        return {
            id: `byte-${index}`,
            type: "bar" as const,
            label: String(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, lsb: value & 1 },
        };
    });
}

/** The least significant bit steganography generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cover?: unknown[]; message?: string } | null) ?? {};
    const cover = Array.isArray(task.cover) && task.cover.length > 0
        ? task.cover.map(toByte)
        : [...DEFAULT_COVER];
    const message = typeof task.message === "string" ? task.message : "HI";
    const allBits = textToBits(message);
    const capacity = cover.length;
    const bits = allBits.slice(0, capacity);
    const recoveredLength = Math.floor(bits.length / 8);
    const working = [...cover];
    const changed = new Set<number>();

    yield {
        stepNumber: 0,
        entities: makeBars(working, changed, new Set(), false),
        edges: [],
        description: `Hiding ${bits.length} bit(s) of "${message}" in the low bits of ${cover.length} cover byte(s).`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            message,
            bits: bits.length,
            capacity,
            truncated: allBits.length > capacity,
            changedCount: 0,
            recovered: "",
        },
    };

    let step = 1;
    let embedded = 0;
    for (let c = 0; c < Math.min(message.length, recoveredLength); c += 1) {
        const ch = message[c] ?? "";
        const charBits = bits.slice(c * 8, c * 8 + 8);
        yield {
            stepNumber: step,
            entities: makeBars(working, changed, new Set(), false),
            edges: [],
            description: `Character ${c} "${ch}" needs eight bits, one per cover byte.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { message, character: ch, index: c, embedded, changedCount: changed.size },
        };
        step += 1;

        const indices = charBits.map((_, b) => c * 8 + b);
        yield {
            stepNumber: step,
            entities: makeBars(working, changed, new Set(indices), false),
            edges: [],
            description: `Plan the low bits for "${ch}": ${charBits.join("")}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { message, character: ch, index: c, plan: [...charBits], embedded, changedCount: changed.size },
        };
        step += 1;

        for (let b = 0; b < charBits.length; b += 1) {
            const at = c * 8 + b;
            const bit = charBits[b] ?? 0;
            working[at] = ((working[at] ?? 0) & 0xfe) | bit;
            changed.add(at);
            embedded += 1;
        }

        yield {
            stepNumber: step,
            entities: makeBars(working, changed, new Set(indices), false),
            edges: [],
            description: `Wrote the eight bits of "${ch}" into bytes ${c * 8} through ${c * 8 + 7}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { message, character: ch, index: c, embedded, changedCount: changed.size },
        };
        step += 1;

        const recoveredSoFar = bitsToText(working.slice(0, embedded).map((v) => v & 1));
        yield {
            stepNumber: step,
            entities: makeBars(working, changed, new Set(indices), false),
            edges: [],
            description: `Recorded the mapping: ${embedded} bit(s) now read back as "${recoveredSoFar}".`,
            codeLineNumber: 4,
            layout: "array",
            meta: { message, character: ch, index: c, embedded, recovered: recoveredSoFar, changedCount: changed.size },
        };
        step += 1;
    }

    const extracted = working.slice(0, embedded).map((v) => v & 1);
    const recovered = bitsToText(extracted);
    yield {
        stepNumber: step,
        entities: makeBars(working, changed, new Set(), false),
        edges: [],
        description: `Read every low bit back: "${recovered}".`,
        codeLineNumber: 5,
        layout: "array",
        meta: { message, embedded, recovered, changedCount: changed.size },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(working, changed, new Set(), true),
        edges: [],
        description: `Done: recovered "${recovered}" after changing ${changed.size} of ${cover.length} byte(s).`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            message,
            embedded,
            recovered,
            changedCount: changed.size,
            coverLength: cover.length,
            truncated: allBits.length > capacity,
            highBitsPreserved: working.every((value, index) => (value >> 1) === ((cover[index] ?? 0) >> 1)),
        },
    };
}

/** The least significant bit steganography module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A pixel stores a number, but the human eye cannot tell 137 from 136. Swap the last bit of many bytes for the bits of a secret message and the carrier looks unchanged while the message rides along inside it. Reading the same low bits in order reconstructs the text.",
        invariants: [
            "Every cover byte keeps its high seven bits, so a modified byte differs by at most one.",
            "Bit i of the message is stored in the low bit of cover byte i.",
            "Reading the low bits of the first 8k bytes returns the first k message characters.",
        ],
        correctness:
            "Writing uses (byte AND 254) OR bit, which clears the low bit and inserts the message bit while leaving the other seven bits untouched. Reading isolates the low bit with AND 1. Since each byte carries exactly one bit and the order is preserved, concatenating eight low bits reproduces the original character code, and induction over the characters shows the whole message is recovered.",
        complexityRationale:
            "Each message bit touches one cover byte with a constant number of bit operations, so embedding and extraction are linear in the number of bits. The working copy of the cover takes space linear in its length.",
        uses: [
            "Embedding watermarks or metadata in images and audio",
            "Covert channels in security exercises and digital forensics",
            "Teaching the difference between secrecy and concealment",
        ],
        references: [
            "Fridrich, Steganography in Digital Media, Cambridge University Press",
            "NIST SP 800-101 Rev. 1, Guidelines on Mobile Device Forensics, data hiding discussion",
        ],
        workedExample:
            "To hide H, whose code 0x48 is 01001000, take eight cover bytes and set their low bits to those eight values. Every byte changes by at most one, and reading the low bits back yields 01001000, which is H again.",
    },
    id: "lsb-steganography",
    name: "LSB Steganography",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(c)" },
    defaultInput: { cover: DEFAULT_COVER, message: "HI" },
    visualType: "array",
    run,
    pseudocode: [
        "copy the cover bytes and expand the message into bits",
        "for each character of the message",
        "take its eight bits from most significant to least significant",
        "replace the low bit of the next cover byte with the message bit",
        "record which cover byte now carries which bit",
        "read the low bits back to recover the message",
        "done: report the recovered text and the changed byte count",
    ],
};

export default module;
