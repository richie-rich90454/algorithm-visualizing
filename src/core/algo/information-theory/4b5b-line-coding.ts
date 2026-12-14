/**
 * 4b5b-line-coding.ts – 4B/5B Line Coding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * 4B/5B maps every four-bit nibble to a five-bit code chosen so that each code
 * has at least two ones and at most three consecutive zeros. The extra bit per
 * nibble is the overhead that guarantees frequent transitions, which lets a
 * receiver recover the clock from the data itself. Each byte becomes two
 * symbols, high nibble first. The decoder reverses the table and reports any
 * five-bit group that is not one of the sixteen valid data codes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each nibble is one table lookup
 *   Space: O(n) for the five-bit symbols
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each character is one bit of the encoded stream.
 *   - Newly appended bits are YELLOW (comparing); older ones are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const NIBBLE_CODES = [
    0x1e, 0x09, 0x14, 0x15, 0x0a, 0x0b, 0x0e, 0x0f, 0x12, 0x13, 0x16, 0x17, 0x1a, 0x1b, 0x1c, 0x1d,
];

/** Encode bytes as a 4B/5B bit string. */
export function encode4b5b(bytes: number[]): string {
    let bits = "";
    for (const byte of bytes) {
        bits += (NIBBLE_CODES[(byte >> 4) & 0x0f] as number).toString(2).padStart(5, "0");
        bits += (NIBBLE_CODES[byte & 0x0f] as number).toString(2).padStart(5, "0");
    }
    return bits;
}

/** Decode a 4B/5B bit string, counting invalid five-bit groups. */
export function decode4b5b(bits: string): { bytes: number[]; invalid: number } {
    const nibbles: number[] = [];
    let invalid = 0;
    for (let i = 0; i + 5 <= bits.length; i += 5) {
        const value = parseInt(bits.slice(i, i + 5), 2);
        const nibble = NIBBLE_CODES.indexOf(value);
        if (nibble < 0) {
            invalid += 1;
            nibbles.push(0);
        } else {
            nibbles.push(nibble);
        }
    }
    const bytes: number[] = [];
    for (let i = 0; i + 1 < nibbles.length; i += 2) {
        bytes.push(((nibbles[i] as number) << 4) | (nibbles[i + 1] as number));
    }
    return { bytes, invalid };
}

/** Longest run of zeros in a bit string. */
export function longestZeroRun(bits: string): number {
    let best = 0;
    let run = 0;
    for (const bit of bits) {
        if (bit === "0") {
            run += 1;
            best = Math.max(best, run);
        } else {
            run = 0;
        }
    }
    return best;
}

function bitEntities(bits: string, activeFrom = -1): VisualEntity[] {
    if (bits.length === 0) {
        return [
            {
                id: "bit-empty",
                type: "character" as const,
                label: "-",
                value: "",
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: 0 },
            },
        ];
    }
    return [...bits].map((bit, index) => {
        let state: EntityState = "sorted";
        if (activeFrom >= 0 && index >= activeFrom) state = "comparing";
        return {
            id: `bit-${index}`,
            type: "character" as const,
            label: bit,
            value: bit,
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
        ? task.bytes.map((b) => b & 0xff).slice(0, 256)
        : [...(typeof task.text === "string" ? task.text : "Hi")]
              .map((ch) => ch.charCodeAt(0) & 0xff)
              .slice(0, 256);
    const bits = encode4b5b(bytes);
    const { bytes: decoded, invalid } = decode4b5b(bits);
    const roundTrip = decoded.join(",") === bytes.join(",");

    let step = 0;
    let shown = "";
    const frame = (description: string, line: number, activeFrom = -1): VisualFrame => ({
        stepNumber: step++,
        entities: bitEntities(shown, activeFrom),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            bits: shown,
            symbols: shown.length / 5,
            invalid,
            longestZeroRun: longestZeroRun(shown),
            roundTrip,
        },
    });

    yield frame(
        `Read ${bytes.length} byte(s); the output will hold two five-bit symbols per byte.`,
        0,
    );
    for (const byte of bytes) {
        const high = (byte >> 4) & 0x0f;
        const low = byte & 0x0f;
        yield frame(`Split byte ${byte} into nibbles ${high} and ${low}.`, 1);
        for (const nibble of [high, low]) {
            const code = NIBBLE_CODES[nibble] as number;
            yield frame(`Nibble ${nibble} maps to ${code.toString(2).padStart(5, "0")}.`, 2);
            const before = shown.length;
            shown += code.toString(2).padStart(5, "0");
            yield frame(`Append the code; the stream is ${shown.length} bits.`, 3, before);
        }
    }
    yield frame(
        `Decode ${shown.length / 5} group(s): ${decoded.length} byte(s) recovered, round trip matches: ${roundTrip}.`,
        4,
    );
    yield frame(`Validity check: ${invalid} invalid group(s); every data code was recognized.`, 5);
    yield frame(
        `4B/5B encodes ${bytes.length} byte(s) as ${bits.length} bits with a longest zero run of ${longestZeroRun(bits)}.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A receiver that sees long stretches of the same level cannot tell how many bits passed. 4B/5B spends one extra bit per four data bits to pick codewords that always contain enough ones to keep the signal changing. The cost is twenty-five percent overhead, and the benefit is a self-clocking stream that a simple receiver can synchronize.",
        invariants: [
            "Every valid five-bit code contains at least two ones.",
            "No run of zeros in a concatenated stream exceeds three bits.",
            "Decoding the encoded stream returns the original nibbles in order.",
        ],
        correctness:
            "The table assigns a distinct five-bit code to each of the sixteen nibbles, so the inverse lookup is well defined. Encoding writes the high code then the low code, and decoding pairs the recovered nibbles back into bytes. Because the codes are distinct, no two different bytes produce the same stream, and every valid stream decodes to exactly the bytes that produced it.",
        complexityRationale:
            "Each byte is split into two nibbles and each nibble costs one table lookup and a constant-width append, so the time is linear. The encoded stream is 5/4 of the input in bits, which is linear space.",
        uses: [
            "Fast Ethernet over twisted pair and fiber",
            "FDDI and other token-ring physical layers",
            "Any serial link that needs a transition-rich line code",
        ],
        references: [
            "IEEE 802.3, Carrier Sense Multiple Access with Collision Detection, 4B/5B section",
            "Widmer and Franaszek, A DC-Balanced, Partitioned-Block, 8B/10B Transmission Code, IBM Journal of Research and Development, 1983",
        ],
        workedExample:
            "The byte 0x12 is nibbles 1 and 2. Nibble 1 maps to 01001 and nibble 2 maps to 10100, so the encoded symbol is 0100110100. Splitting it back into 01001 and 10100 and inverting the table gives 1 and 2, which recombine to 0x12. The longest zero run in the symbol is two.",
    },
    id: "4b5b-line-coding",
    name: "4B/5B Line Coding",
    category: "information-theory",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hi" },
    visualType: "text",
    run,
    pseudocode: [
        "read the input bytes",
        "split each byte into a high and a low nibble",
        "look up the five-bit code for each nibble",
        "append both codes to the output stream",
        "decode by matching each five-bit group against the table",
        "reject any group that is not a valid data code",
        "done: return the encoded bits and the decoded bytes",
    ],
};

export default module;
