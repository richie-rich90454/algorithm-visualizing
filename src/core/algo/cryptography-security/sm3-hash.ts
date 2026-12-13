/**
 * sm3-hash.ts - The SM3 Cryptographic Hash Function
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SM3 is a 256-bit Merkle-Damgard hash standardized in GB/T 32905-2016. The
 * message is padded to 512-bit blocks, each block is expanded into 68 message
 * words and 64 combined words, and 64 rounds mix eight 32-bit working
 * variables with two boolean functions, two bit permutations, and a rotating
 * round constant. After every block the working variables are xored into the
 * chaining value, which becomes the digest when the message is exhausted.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for a message of n bits, with 64 rounds per 512-bit block
 *   Space: O(1) beyond the padded copy of the message
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Eight bars show the working variables A through H.
 *   - The active round is highlighted; the chaining value is reported in meta.
 *   - The final frame shows the 256-bit digest as green bars.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Initial chaining value from the standard. */
const IV = [
    0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600,
    0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e,
];

/** Rotate a 32-bit word left by n bits. */
function rotl(value: number, n: number): number {
    const shift = n & 31;
    if (shift === 0) return value >>> 0;
    return ((value << shift) | (value >>> (32 - shift))) >>> 0;
}

/** Permutation P0 used on the second round message. */
function p0(value: number): number {
    return (value ^ rotl(value, 9) ^ rotl(value, 17)) >>> 0;
}

/** Permutation P1 used during message expansion. */
function p1(value: number): number {
    return (value ^ rotl(value, 15) ^ rotl(value, 23)) >>> 0;
}

/** Boolean function FF, parity for the first 16 rounds and majority after. */
function ff(x: number, y: number, z: number, round: number): number {
    return round < 16 ? (x ^ y ^ z) >>> 0 : ((x & y) | (x & z) | (y & z)) >>> 0;
}

/** Boolean function GG, parity for the first 16 rounds and choice after. */
function gg(x: number, y: number, z: number, round: number): number {
    return round < 16 ? (x ^ y ^ z) >>> 0 : ((x & y) | (~x & z)) >>> 0;
}

/** Pad the byte message with a 1 bit, zeros, and the 64-bit big-endian length. */
function padBytes(message: number[]): number[] {
    const padded = [...message, 0x80];
    while (padded.length % 64 !== 56) padded.push(0);
    const bits = message.length * 8;
    const high = Math.floor(bits / 0x100000000);
    const low = bits >>> 0;
    for (let i = 3; i >= 0; i -= 1) padded.push((high >>> (i * 8)) & 0xff);
    for (let i = 3; i >= 0; i -= 1) padded.push((low >>> (i * 8)) & 0xff);
    return padded;
}

/** Read the 16 big-endian words of one 512-bit block. */
function blockWords(bytes: number[], block: number): number[] {
    const words: number[] = [];
    for (let i = 0; i < 16; i += 1) {
        const offset = block * 64 + i * 4;
        words.push(
            (((bytes[offset] ?? 0) << 24) |
                ((bytes[offset + 1] ?? 0) << 16) |
                ((bytes[offset + 2] ?? 0) << 8) |
                (bytes[offset + 3] ?? 0)) >>> 0,
        );
    }
    return words;
}

/** Expand 16 block words into 68 message words. */
function expand(block: number[]): number[] {
    const w = new Array<number>(68);
    for (let j = 0; j < 16; j += 1) w[j] = block[j] ?? 0;
    for (let j = 16; j < 68; j += 1) {
        const mixed = (w[j - 16]! ^ w[j - 9]! ^ rotl(w[j - 3]!, 15)) >>> 0;
        w[j] = (p1(mixed) ^ rotl(w[j - 13]!, 7) ^ w[j - 6]!) >>> 0;
    }
    return w;
}

/** Format eight words as a lowercase hexadecimal digest. */
function toHex(words: number[]): string {
    return words.map((word) => (word >>> 0).toString(16).padStart(8, "0")).join("");
}

/** Build the eight working-variable bars. */
function makeBars(words: number[], state: EntityState = "idle"): VisualEntity[] {
    return words.map((word, index) => ({
        id: `state-${index}`,
        type: "bar" as const,
        label: (word >>> 0).toString(16).padStart(8, "0"),
        value: word >>> 0,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, name: String.fromCharCode(65 + index) },
    }));
}

/** The SM3 generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "abc";
    const message = [...new TextEncoder().encode(text)];
    const padded = padBytes(message);
    const blockCount = padded.length / 64;
    let chaining = [...IV];
    let step = 0;
    let rounds = 0;

    const frame = (
        words: number[],
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
        state: EntityState = "idle",
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(words, state),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { digest: toHex(chaining), rounds, blocks: blockCount, ...meta },
    });

    yield frame(
        chaining,
        `Padded ${message.length} byte(s) with a 1 bit, zeros, and the bit length, producing ${blockCount} block(s).`,
        0,
        { phase: "padding" },
    );
    step += 1;
    yield frame(chaining, "Initialized the chaining value with the eight SM3 constants.", 1, {
        phase: "init",
    });
    step += 1;

    for (let block = 0; block < blockCount; block += 1) {
        const words = blockWords(padded, block);
        yield frame(chaining, `Loading 512-bit block ${block + 1} of ${blockCount}.`, 2, {
            block,
            phase: "block",
        });
        step += 1;

        const w = expand(words);
        yield frame(chaining, `Expanded the block into 68 message words and 64 combined words.`, 3, {
            block,
            phase: "expand",
            w0: w[0]!,
            w67: w[67]!,
        });
        step += 1;

        yield frame(chaining, `Beginning the 64 compression rounds for block ${block + 1}.`, 4, {
            block,
            phase: "rounds",
        });
        step += 1;

        let [a, b, c, d, e, f, g, h] = chaining as [
            number, number, number, number, number, number, number, number,
        ];
        for (let j = 0; j < 64; j += 1) {
            const constant = j < 16 ? 0x79cc4519 : 0x7a879d8a;
            const a12 = rotl(a, 12);
            const ss1 = rotl((a12 + e + rotl(constant, j % 32)) >>> 0, 7);
            const ss2 = (ss1 ^ a12) >>> 0;
            const tt1 = (((ff(a, b, c, j) + d) >>> 0) + ss2 + ((w[j]! ^ w[j + 4]!) >>> 0)) >>> 0;
            const tt2 = (((gg(e, f, g, j) + h) >>> 0) + ss1 + w[j]!) >>> 0;
            d = c;
            c = rotl(b, 9);
            b = a;
            a = tt1;
            h = g;
            g = rotl(f, 19);
            f = e;
            e = p0(tt2);
            rounds += 1;
            yield frame(
                [a, b, c, d, e, f, g, h],
                `Round ${j}: SS1 = ${ss1.toString(16)}, SS2 = ${ss2.toString(16)}, W[${j}] = ${w[j]!.toString(16)}.`,
                5,
                { block, round: j, w: w[j]!, w1: (w[j]! ^ w[j + 4]!) >>> 0, phase: "round" },
                "comparing",
            );
            step += 1;
        }

        chaining = chaining.map((word, index) => {
            const working = [a, b, c, d, e, f, g, h][index] ?? 0;
            return (word ^ working) >>> 0;
        });
        yield frame(
            chaining,
            `Block ${block + 1} compressed: chaining value is now ${toHex(chaining).slice(0, 16)}...`,
            6,
            { block, phase: "compress" },
        );
        step += 1;
    }

    yield frame(chaining, `Done: the 256-bit SM3 digest is ${toHex(chaining)}.`, 7, {
        phase: "done",
        digest: toHex(chaining),
    }, "sorted");
}

/** The SM3 hash module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "SM3 processes the message one 512-bit block at a time. Each block is expanded into many derived words, then fed through 64 rounds that stir eight working variables together with bitwise mixing and rotations. The result of each block is xored into a running chaining value, so every later block depends on every earlier one. The final chaining value is the digest.",
        invariants: [
            "The padded length is always a multiple of 512 bits and encodes the original bit length in the last eight bytes.",
            "The chaining value is 256 bits wide and is updated only after a full block finishes.",
            "Each round is a bijective update of the eight working variables for a fixed message word.",
        ],
        correctness:
            "The compression is a deterministic function of the block and the chaining value, so equal messages produce equal digests. The length encoding makes the padding unambiguous, which prevents two different messages from padding to the same block sequence. SM3 is designed so that changing one input bit spreads through the expansion and all 64 rounds, which is what makes finding collisions or preimages hard.",
        complexityRationale:
            "Padding copies the message once. Each 512-bit block costs 64 rounds of constant work plus the 68-word expansion, so the total is linear in the message length. Only one chaining value and one expanded block are held at a time, which is O(1) extra space beyond the padded input.",
        uses: [
            "Digital signatures and certificate chains that specify a Chinese national standard",
            "Password-based key derivation when combined with a salt and many iterations",
            "Integrity checks where a 256-bit digest is required",
        ],
        references: [
            "GB/T 32905-2016, SM3 cryptographic hash algorithm",
            "Wang et al., The SM3 Hash Function, published analysis",
        ],
        workedExample:
            "For the message abc the UTF-8 bytes are 61 62 63. After padding, the single block ends with the bit length 24, and 64 rounds produce the digest 66c7f0f4 62eeedd9 d1f2d46b dc10e4e2 4167c487 5cf2f7a2 297da02b 8f4ba8e0.",
    },
    id: "sm3-hash",
    name: "SM3 Hash",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "abc" },
    visualType: "array",
    run,
    pseudocode: [
        "pad the message with a 1 bit, zeros, and the 64-bit length",
        "initialize the chaining value with the eight SM3 constants",
        "for each 512-bit block of the padded message",
        "expand the block into 68 message words and 64 combined words",
        "for each of the 64 compression rounds",
        "compute SS1 and SS2, then update A through H with FF, GG, and the permutations",
        "xor the working variables into the chaining value",
        "done: return the 256-bit digest in hexadecimal",
    ],
};

export default module;
