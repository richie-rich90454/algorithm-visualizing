/**
 * md4-hash.ts - The MD4 Message Digest
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MD4 pads a message into 512-bit blocks, then folds each block into four
 * 32-bit chaining registers over 48 steps. Each step adds a message word and a
 * round constant to one register, mixes the other three registers through a
 * Boolean function, and rotates the result. Three rounds with the choice,
 * majority, and xor functions produce a 128-bit digest. MD4 is historically
 * important but no longer collision resistant.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n message bytes (48 steps per 64-byte block)
 *   Space: O(n) for the padded message plus O(1) working state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the chaining registers A, B, C, and D.
 *   - The register just updated is yellow; the others are idle.
 *   - The final frame turns all four bars green and reports the digest.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MASK = 0xffffffff;

function rotl(x: number, s: number): number {
    return (((x << s) | (x >>> (32 - s))) >>> 0) & MASK;
}

function f(x: number, y: number, z: number): number {
    return (x & y) | (~x & z);
}

function g(x: number, y: number, z: number): number {
    return (x & y) | (x & z) | (y & z);
}

function h(x: number, y: number, z: number): number {
    return x ^ y ^ z;
}

function padMessage(bytes: number[]): number[] {
    const padded = [...bytes, 0x80];
    while (padded.length % 64 !== 56) padded.push(0);
    const bitLength = bytes.length * 8;
    for (let i = 0; i < 4; i += 1) padded.push((bitLength >>> (8 * i)) & 0xff);
    padded.push(0, 0, 0, 0);
    return padded;
}

function wordToHexLE(word: number): string {
    let out = "";
    for (let i = 0; i < 4; i += 1) out += (((word >>> (8 * i)) & 0xff) >>> 0).toString(16).padStart(2, "0");
    return out;
}

function makeBars(a: number, b: number, c: number, d: number, active: number, state: EntityState = "idle"): VisualEntity[] {
    const values = [a, b, c, d];
    const labels = ["A", "B", "C", "D"];
    return values.map((value, index) => ({
        id: `register-${labels[index]}`,
        type: "bar" as const,
        label: `${labels[index]}=${wordToHexLE(value)}`,
        value: value >>> 0,
        state: index === active ? "comparing" : state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { register: labels[index] ?? "", index },
    }));
}

const ROUNDS = [
    { fn: f, constant: 0, shifts: [3, 7, 11, 19], order: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], line: 3 },
    {
        fn: g,
        constant: 0x5a827999,
        shifts: [3, 5, 9, 13],
        order: [0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15],
        line: 4,
    },
    {
        fn: h,
        constant: 0x6ed9eba1,
        shifts: [3, 9, 11, 15],
        order: [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15],
        line: 5,
    },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "abc";
    const bytes = [...text].map((ch) => ch.charCodeAt(0) & 0xff);
    const padded = padMessage(bytes);

    let a = 0x67452301;
    let b = 0xefcdab89;
    let c = 0x98badcfe;
    let d = 0x10325476;
    let step = 0;

    const meta = (round: number, stepInRound: number, messageWord: number, digest: string) => ({
        a: a >>> 0,
        b: b >>> 0,
        c: c >>> 0,
        d: d >>> 0,
        round,
        stepInRound,
        messageWord,
        digest,
    });

    yield {
        stepNumber: step,
        entities: makeBars(a, b, c, d, -1),
        edges: [],
        description: `Padding "${text}" (${bytes.length} bytes) with a one bit, zeros, and the 64-bit length to ${padded.length} bytes.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(-1, 0, -1, ""),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(a, b, c, d, -1),
        edges: [],
        description: "Initializing the chaining registers to the MD4 constants.",
        codeLineNumber: 1,
        layout: "array",
        meta: meta(-1, 0, -1, ""),
    };
    step += 1;

    const blocks = padded.length / 64;
    for (let block = 0; block < blocks; block += 1) {
        const words: number[] = [];
        for (let i = 0; i < 16; i += 1) {
            const base = block * 64 + i * 4;
            words.push(
                ((padded[base] ?? 0) | ((padded[base + 1] ?? 0) << 8) | ((padded[base + 2] ?? 0) << 16) | ((padded[base + 3] ?? 0) << 24)) >>> 0,
            );
        }
        const aa = a;
        const bb = b;
        const cc = c;
        const dd = d;

        yield {
            stepNumber: step,
            entities: makeBars(a, b, c, d, -1),
            edges: [],
            description: `Processing block ${block + 1} of ${blocks}, read as sixteen little-endian words.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta(-1, 0, -1, ""),
        };
        step += 1;

        for (let round = 0; round < ROUNDS.length; round += 1) {
            const { fn, constant, shifts, order, line } = ROUNDS[round]!;
            for (let i = 0; i < 16; i += 1) {
                const wordIndex = order[i]!;
                const shift = shifts[i % 4]!;
                const mixed = fn(b, c, d) >>> 0;
                const next = rotl((a + mixed + (words[wordIndex] ?? 0) + constant) >>> 0, shift);
                a = d;
                d = c;
                c = b;
                b = next;
                yield {
                    stepNumber: step,
                    entities: makeBars(a, b, c, d, 1),
                    edges: [],
                    description: `Round ${round + 1}, step ${i + 1}: register A mixes with message word ${wordIndex} and rotates left by ${shift}.`,
                    codeLineNumber: line,
                    layout: "array",
                    meta: meta(round, i, wordIndex, ""),
                };
                step += 1;
            }
        }

        a = (a + aa) >>> 0;
        b = (b + bb) >>> 0;
        c = (c + cc) >>> 0;
        d = (d + dd) >>> 0;
        yield {
            stepNumber: step,
            entities: makeBars(a, b, c, d, -1, "sorted"),
            edges: [],
            description: `Adding the working registers back into the chaining state after block ${block + 1}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: meta(3, 0, -1, ""),
        };
        step += 1;
    }

    const digest = wordToHexLE(a) + wordToHexLE(b) + wordToHexLE(c) + wordToHexLE(d);
    yield {
        stepNumber: step,
        entities: makeBars(a, b, c, d, -1, "sorted"),
        edges: [],
        description: `MD4 digest of "${text}" is ${digest}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: meta(3, 0, -1, digest),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "MD4 squeezes a message through four 32-bit registers. Every step updates one register using the other three, one message word, and a rotation, then shifts the roles of the registers. Three rounds apply three different mixing functions, and after every block the registers are added back into a running state. The final register values, read little-endian, are the digest.",
        invariants: [
            "The message is processed in 64-byte blocks after padding to a multiple of 64.",
            "Each step updates exactly one register and rotates the register roles.",
            "The chaining state after a block is the state before it plus the block's working registers, modulo 2 to the 32.",
            "The digest is the chaining state after the final block, serialized little-endian.",
        ],
        correctness:
            "The compression function is a fixed sequence of additions, Boolean combinations, and rotations, all deterministic and invertible in structure but lossy in output. Padding encodes the message length so distinct messages of different lengths cannot collide by sharing a padded block sequence, and the length is appended little-endian. Feeding every block through the same 48-step schedule and adding the working registers back implements the MD4 specification exactly, so the final state matches the reference digest, as the companion test checks against published vectors.",
        complexityRationale:
            "Each 64-byte block runs 48 constant-time steps, so the work is linear in the number of blocks and therefore in the message length. The padded copy takes linear space, while the four registers and a few words are constant extra space.",
        uses: [
            "Historical password and file integrity hashing",
            "Building block in early challenge-response protocols",
            "A teaching example of the Merkle-Damgard design before MD5 and SHA",
        ],
        references: [
            "Rivest, The MD4 Message-Digest Algorithm, RFC 1320, 1992",
            "Menezes, Oorschot, and Vanstone, Handbook of Applied Cryptography, chapter 9",
        ],
        workedExample:
            'For the message "abc" the padded block holds the words built from 61 62 63 80 followed by zeros and the bit length 24. After three rounds of 16 steps the chaining state reads a448017a af21d852 5fc10ae8 7aa6729d, and serializing each word little-endian gives the digest a448017aaf21d8525fc10ae87aa6729d.',
    },
    id: "md4-hash",
    name: "MD4 Message Digest",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "abc" },
    visualType: "array",
    run,
    pseudocode: [
        "pad the message with a one bit, zeros, and the 64-bit length",
        "initialize four registers to the MD4 constants",
        "for each 64-byte block of the padded message",
        "round one: mix with the choice function, rotate by 3, 7, 11, 19",
        "round two: mix with the majority function and add a constant",
        "round three: mix with xor and add another constant",
        "add the working registers back into the chaining state",
        "done: serialize the four registers little-endian as the digest",
    ],
};

export default module;
