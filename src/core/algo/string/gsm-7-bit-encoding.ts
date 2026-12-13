/**
 * gsm-7-bit-encoding.ts – GSM 7-bit default alphabet packing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SMS and other GSM networks send text as a stream of seven-bit characters
 * (septets) drawn from the GSM 03.38 default alphabet. Because the transport
 * carries octets, the septets are packed least-significant-bit first: each
 * septet is shifted above the bits already buffered, and every complete group
 * of eight bits is emitted as one byte. A few characters, such as braces and
 * the euro sign, are not in the basic table and are sent as an escape septet
 * (27) followed by a code from the extension table.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each character becomes one or two septets
 *   Space: O(n) for the packed octets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input text stays on the left; the packed hex bytes grow on the right.
 *   - Newly emitted bytes are YELLOW (comparing); older bytes are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The bit buffer is the heart to teach: seven bits in, eight bits out.
 *   - ceil(7n / 8) octets carry n septets, so the last byte is often partial.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** GSM 03.38 default alphabet, indexed by septet value 0..127. */
const BASIC =
    "@£$¥èéùìòÇ\nØø\rÅå" +
    "Δ_ΦΓΛΩΠΨΣΘΞ\u001bÆæßÉ" +
    " !\"#¤%&'()*+,-./" +
    "0123456789:;<=>?" +
    "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§" +
    "¿abcdefghijklmnopqrstuvwxyzäöñüà";

/** GSM 03.38 extension table, sent after the escape septet 27. */
const EXTENSION: Record<string, number> = {
    "\f": 0x0a,
    "^": 0x14,
    "{": 0x28,
    "}": 0x29,
    "\\": 0x2f,
    "[": 0x3c,
    "~": 0x3d,
    "]": 0x3e,
    "|": 0x40,
    "€": 0x65,
};

/** Map text to septets, using the escape sequence for extension characters. */
function toSeptets(text: string): number[] {
    const septets: number[] = [];
    for (const char of Array.from(text)) {
        const extended = EXTENSION[char];
        if (extended !== undefined) {
            septets.push(0x1b, extended);
        } else {
            const code = BASIC.indexOf(char);
            septets.push(code >= 0 ? code : 63);
        }
    }
    return septets;
}

/** Format packed octets as uppercase hex. */
function toHex(bytes: number[]): string {
    return bytes.map((byte) => byte.toString(16).padStart(2, "0").toUpperCase()).join(" ");
}

/**
 * Build the frame entities for the input and the packed output so far.
 *
 * @param text The original input text.
 * @param packed The octets produced so far.
 * @param activeFrom First hex character to paint as newly emitted, or -1.
 * @returns Character entities for the text layout.
 */
function makeView(text: string, packed: number[], activeFrom = -1): VisualEntity[] {
    const hex = toHex(packed);
    const display = `${text} => ${hex}`;
    const outputStart = text.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= outputStart) {
            const isNew = activeFrom >= 0 && index >= outputStart + activeFrom;
            state = isNew ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The GSM 7-bit packing generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hi!";
    const septets = toSeptets(text);

    let step = 0;
    let buffer = 0;
    let bits = 0;
    const packed: number[] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        activeFrom = -1,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeView(text, packed, activeFrom),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { text, septets: septets.slice(), packed: packed.slice(), bufferedBits: bits, ...extra },
    });

    yield frame(`Map "${text}" to ${septets.length} GSM septet(s): ${septets.join(", ")}.`, 0);

    yield frame("Start with an empty bit buffer and zero buffered bits.", 1);

    for (let i = 0; i < septets.length; i += 1) {
        const septet = septets[i] as number;
        yield frame(`Take septet ${i}: value ${septet}.`, 2);

        buffer |= septet << bits;
        bits += 7;
        yield frame(`Append ${septet} above the buffer: ${bits} bit(s) buffered.`, 3);

        if (bits >= 8) {
            yield frame(`${bits} bit(s) are buffered, at least eight: emit a byte.`, 4);
            const byte = buffer & 0xff;
            buffer >>>= 8;
            bits -= 8;
            const beforeHex = toHex(packed).length + (packed.length > 0 ? 1 : 0);
            packed.push(byte);
            yield frame(`Emit the low byte 0x${byte.toString(16).toUpperCase()} and keep ${bits} bit(s).`, 5, beforeHex);
        } else {
            yield frame(`Only ${bits} bit(s) are buffered, so wait for the next septet.`, 4);
        }
    }

    if (bits > 0) {
        const byte = buffer & 0xff;
        packed.push(byte);
        yield frame(`Pad the final ${bits} bit(s) with zeros and emit 0x${byte.toString(16).toUpperCase()}.`, 6);
    } else {
        yield frame("No partial byte remains to pad.", 6);
    }

    yield frame(`Done: ${septets.length} septet(s) packed into ${packed.length} octet(s): ${toHex(packed)}.`, 7, -1, {
        octets: packed.length,
    });
}

/** The GSM 7-bit encoding module, registered with the engine. */
const module: AlgorithmModule = {
    id: "gsm-7-bit-encoding",
    name: "GSM 7-bit Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hi!" },
    visualType: "text",
    run,
    pseudocode: [
        "map each character to its 7-bit GSM code (escape for the extension table)",
        "start with an empty bit buffer and zero buffered bits",
        "for each septet",
        "append the septet above the buffered bits",
        "while at least eight bits are buffered",
        "emit the low byte and keep the remaining bits",
        "pad the final partial byte with zero bits",
        "done: report the packed octets",
    ],
    education: {
        intuition:
            "Seven-bit characters do not line up with eight-bit bytes. The fix is a shared buffer: add each septet at the current bit offset, and whenever the buffer holds eight bits, cut off the low byte. Leftover bits stay in the buffer for the next septet, which is why consecutive characters share bytes.",
        invariants: [
            "After processing k septets, buffer holds exactly the 7k bits not yet emitted, shifted down to bit zero.",
            "Concatenating the emitted bytes with the buffer, low bits first, reproduces the septet stream.",
            "The number of emitted octets is floor(7k / 8) at any point.",
        ],
        correctness:
            "The packing is little-endian bit concatenation. Appending septet s at offset b writes s into bits b..b+6 without disturbing earlier bits, and emitting the low byte removes exactly the eight bits already finalized. By induction the emitted bytes plus the buffer equal the concatenation of all septets processed so far. After the last septet, zero padding completes the final byte, so decoding the octets recovers the septet stream and therefore the mapped text.",
        complexityRationale:
            "Each character is mapped once and each septet is shifted into the buffer once, while each emitted byte is written once. The total work is linear in the text length, and the output is at most one eighth larger than the septet count.",
        uses: [
            "SMS text encoding on GSM networks",
            "Compact text storage for constrained devices",
            "Teaching bit-level packing and escape sequences",
        ],
        references: [
            "3GPP TS 23.038, Alphabets and language-specific information",
            "3GPP TS 23.040, Technical realization of the Short Message Service",
        ],
        workedExample:
            "For \"Hi!\" the septets are 72, 105, 33. After 72 the buffer has 7 bits. Adding 105 makes 14 bits, so the low byte 0xC8 is emitted and 6 bits remain. Adding 33 makes 13 bits, the low byte 0x74 is emitted, and 5 bits remain. Zero padding emits the final byte 0x08, giving C8 74 08.",
    },
};

export default module;
