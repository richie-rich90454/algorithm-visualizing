/**
 * hc-128-stream-cipher.ts - HC-128 Stream Cipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HC-128 is a software-oriented stream cipher by Hongjun Wu. A 128-bit key and
 * a 128-bit IV expand into a 1280-word table W that is split into two 512-word
 * tables P and Q. After a 1024-step warm-up, each keystream word updates one
 * table entry with a nonlinear g function and mixes in a table-dependent h
 * function. The cipher is symmetric: XORing a keystream word with plaintext
 * encrypts, and XORing again decrypts.
 *
 * This module is an exact integer model of the HC-128 word recurrence. It is a
 * teaching visualization, not a hardened cryptographic library.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n keystream words
 *   Space: O(1) state: 1280 fixed 32-bit words
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows an eight-word window of table P.
 *   - Row 1 shows the same window of table Q.
 *   - Row 2 shows the keystream words produced so far in hexadecimal.
 *   - The word being updated is yellow; the neighboring words it reads are blue.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MASK = 0xffffffff;

function rotr(value: number, shift: number): number {
    return ((value >>> shift) | (value << (32 - shift))) >>> 0;
}

function rotl(value: number, shift: number): number {
    return ((value << shift) | (value >>> (32 - shift))) >>> 0;
}

/** Sum modulo 2^32; every partial sum stays exact in a double. */
function add32(...values: number[]): number {
    let sum = 0;
    for (const value of values) {
        sum = (sum + (value >>> 0)) >>> 0;
    }
    return sum;
}

function f1(x: number): number {
    return (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0;
}

function f2(x: number): number {
    return (rotr(x, 17) ^ rotr(x, 19) ^ (x >>> 10)) >>> 0;
}

function g1(x: number, y: number, z: number): number {
    return add32((rotr(x, 10) ^ rotr(z, 23)) >>> 0, rotr(y, 8));
}

function g2(x: number, y: number, z: number): number {
    return add32((rotl(x, 10) ^ rotl(z, 23)) >>> 0, rotl(y, 8));
}

function h1(x: number, q: Uint32Array): number {
    return add32(q[x & 0xff]!, q[256 + ((x >>> 16) & 0xff)]!);
}

function h2(x: number, p: Uint32Array): number {
    return add32(p[x & 0xff]!, p[256 + ((x >>> 16) & 0xff)]!);
}

export interface Hc128State {
    P: Uint32Array;
    Q: Uint32Array;
}

/** Expand the key and IV into P and Q and run the 1024-step warm-up. */
export function hc128Initialize(key: number[], iv: number[]): Hc128State {
    const W = new Uint32Array(1280);
    for (let i = 0; i < 4; i += 1) {
        W[i] = (key[i] ?? 0) >>> 0;
        W[i + 4] = (iv[i] ?? 0) >>> 0;
        W[i + 8] = (key[i] ?? 0) >>> 0;
        W[i + 12] = (iv[i] ?? 0) >>> 0;
    }
    for (let i = 16; i < 1280; i += 1) {
        W[i] = add32(f2(W[i - 2]!), W[i - 7]!, f1(W[i - 15]!), W[i - 16]!, i);
    }
    const P = W.slice(256, 768);
    const Q = W.slice(768, 1280);
    for (let i = 0; i < 512; i += 1) {
        P[i] = (add32(P[i]!, g1(P[(i - 3) & 511]!, P[(i - 10) & 511]!, P[(i - 511) & 511]!)) ^ h1(P[(i - 12) & 511]!, Q)) >>> 0;
    }
    for (let i = 0; i < 512; i += 1) {
        Q[i] = (add32(Q[i]!, g2(Q[(i - 3) & 511]!, Q[(i - 10) & 511]!, Q[(i - 511) & 511]!)) ^ h2(Q[(i - 12) & 511]!, P)) >>> 0;
    }
    return { P, Q };
}

/** Produce one keystream word and advance the tables by one step. */
export function hc128Word(state: Hc128State, step: number): number {
    const j = step & 511;
    if ((step & 1023) < 512) {
        const P = state.P;
        P[j] = add32(P[j]!, g1(P[(j - 3) & 511]!, P[(j - 10) & 511]!, P[(j - 511) & 511]!));
        return (h1(P[(j - 12) & 511]!, state.Q) ^ P[j]!) >>> 0;
    }
    const Q = state.Q;
    Q[j] = add32(Q[j]!, g2(Q[(j - 3) & 511]!, Q[(j - 10) & 511]!, Q[(j - 511) & 511]!));
    return (h2(Q[(j - 12) & 511]!, state.P) ^ Q[j]!) >>> 0;
}

/** Convenience wrapper: initialize once and return the first count words. */
export function hc128Keystream(key: number[], iv: number[], count: number): number[] {
    const state = hc128Initialize(key, iv);
    const out: number[] = [];
    for (let i = 0; i < count; i += 1) {
        out.push(hc128Word(state, i));
    }
    return out;
}

const WINDOW = 8;

function hex(value: number): string {
    return `0x${(value >>> 0).toString(16).padStart(8, "0")}`;
}

function windowOf(table: Uint32Array, center: number): Array<{ index: number; value: number }> {
    const out: Array<{ index: number; value: number }> = [];
    for (let c = 0; c < WINDOW; c += 1) {
        const index = (center - (WINDOW - 1) + c + 512) % 512;
        out.push({ index, value: table[index]! });
    }
    return out;
}

function makeCells(
    pValues: Array<{ index: number; value: number }>,
    qValues: Array<{ index: number; value: number }>,
    keystream: number[],
    j: number,
    state: "setup" | "step",
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const row = (r: number, entries: Array<{ index: number; value: number }>, prefix: string): void => {
        for (let col = 0; col < WINDOW; col += 1) {
            const entry = entries[col];
            let cellState: EntityState = "idle";
            if (entry && state === "step") {
                if (entry.index === j) {
                    cellState = "active";
                } else if (entry.index === (j - 3 + 512) % 512 || entry.index === (j - 10 + 512) % 512 || entry.index === (j - 511 + 512) % 512) {
                    cellState = "comparing";
                } else if (entry.index === (j - 12 + 512) % 512) {
                    cellState = "highlight";
                }
            }
            cells.push({
                id: `cell-${r}-${col}`,
                type: "cell",
                label: entry ? `${prefix}[${entry.index}]=${hex(entry.value)}` : "-",
                value: entry ? entry.value : -1,
                state: entry ? cellState : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col, index: entry ? entry.index : -1, value: entry ? entry.value : -1 },
            });
        }
    };
    row(0, pValues, "P");
    row(1, qValues, "Q");
    for (let col = 0; col < WINDOW; col += 1) {
        const word = keystream[col];
        cells.push({
            id: `cell-2-${col}`,
            type: "cell",
            label: word === undefined ? "-" : hex(word),
            value: word ?? -1,
            state: word === undefined ? "idle" : col === keystream.length - 1 ? "active" : "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col, keystream: word ?? -1 },
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { key?: number[]; iv?: number[]; words?: number } | null) ?? {};
    const key = Array.isArray(task.key) && task.key.length === 4 ? task.key : [0x0f1e2d3c, 0x4b5a6978, 0x8796a5b4, 0xc3d2e1f0];
    const iv = Array.isArray(task.iv) && task.iv.length === 4 ? task.iv : [0x12345678, 0x9abcdef0, 0x0fedcba9, 0x87654321];
    const words = Math.max(1, Math.min(WINDOW, Math.floor(Number(task.words ?? 5)) || 5));

    const state = hc128Initialize(key, iv);
    const keystream: number[] = [];
    let step = 0;

    const emit = (description: string, codeLine: number, j: number, phase: "setup" | "step"): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(windowOf(state.P, j), windowOf(state.Q, j), [...keystream], j, phase),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "grid",
            meta: {
                rows: 3,
                cols: WINDOW,
                j,
                table: (step & 1023) < 512 ? "P" : "Q",
                keystreamHex: keystream.map(hex),
                keystreamDecimal: [...keystream],
                warmupComplete: true,
            },
        };
        step += 1;
        return frame;
    };

    const keyEntries = key.map((value, index) => ({ index, value }));
    const ivEntries = iv.map((value, index) => ({ index, value }));
    yield {
        stepNumber: 0,
        entities: makeCells(keyEntries, ivEntries, [], 0, "setup"),
        edges: [],
        description: `Loaded a 128-bit key and IV; the first four cells of each row are the 32-bit words fed into the expansion.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 3, cols: WINDOW, key: key.map(hex), iv: iv.map(hex), warmupComplete: false },
    };
    step += 1;

    yield emit(`Expanded W[0..1279] and split it into P = W[256..767] and Q = W[768..1279].`, 1, 0, "setup");
    yield emit(`Warm-up finished: P and Q were each updated 512 times with their g and h functions and the output discarded.`, 2, 0, "setup");

    for (let k = 0; k < words; k += 1) {
        const j = k & 511;
        const table = (k & 1023) < 512 ? "P" : "Q";
        yield emit(`Step ${k}: the index ${j} selects table ${table} because ${k} modulo 1024 is ${(k & 1023) < 512 ? "below" : "at least"} 512.`, 3, j, "step");
        const word = hc128Word(state, k);
        keystream.push(word);
        yield emit(`Updated ${table}[${j}] with g; the neighboring words at j-3, j-10 and j-511 are read modulo 512.`, 4, j, "step");
        yield emit(`Combined the updated word with h to produce keystream word ${hex(word)}.`, 5, j, "step");
        yield emit(`Advance the step index to ${k + 1}; the next step uses ${(k + 1 & 1023) < 512 ? "P" : "Q"}.`, 6, j, "step");
    }

    yield emit(
        `Done: ${keystream.length} keystream word(s) produced; their hexadecimal values are ${keystream.map(hex).join(", ")}.`,
        7,
        (words - 1) & 511,
        "step",
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "HC-128 behaves like two coupled array-based generators. A key and IV are stretched into a large table, then split in half. At each step one half is updated with a nonlinear function of a few nearby words, and another function picks two far-apart words from the other half to mix in. The output is the updated word XORed with that mix. Because the update is invertible and both halves feed each other, the output depends on the whole key in a complicated way.",
        invariants: [
            "Each step updates exactly one of P or Q, alternating every 512 steps.",
            "All arithmetic on words is modulo 2 to the 32.",
            "The same key and IV always produce the same keystream.",
            "XORing the keystream with ciphertext restores the plaintext.",
        ],
        correctness:
            "The algorithm is defined by its table recurrence, so correctness is by construction: the warm-up runs the same update as the keystream phase with the output discarded, and each keystream word is a deterministic function of the key and IV through the tables. Decryption works because XOR is its own inverse and both sides generate the identical keystream from the same key and IV. The 1024-step warm-up ensures every table entry depends on every key and IV bit before any output is released.",
        complexityRationale:
            "Each keystream word performs a constant number of 32-bit additions, XORs, and rotations, so n words cost O(n) time. The two tables hold exactly 1024 words plus the expansion buffer, which is a constant independent of n, so space is O(1).",
        uses: [
            "Teaching the design of software-oriented stream ciphers",
            "Comparing ARX-based ciphers with substitution-permutation designs",
            "Studying the eSTREAM portfolio of lightweight primitives",
        ],
        references: [
            "Wu, The Stream Cipher HC-128, eSTREAM portfolio document, 2008",
            "Wu, Cryptanalysis of the HC-128 Stream Cipher, 2008",
            "Biryukov and Khovratovich, Related-key attack on HC-128, 2008",
        ],
        workedExample:
            "After initialization the first step has j = 0, so P[0] is replaced by P[0] + g1(P[509], P[502], P[1]). The output is P[0] XOR h1(P[500]), where h1 reads Q at two byte-selected indices. The next step uses P[1], and after 512 steps the updates switch to Q.",
    },
    id: "hc-128-stream-cipher",
    name: "HC-128 Stream Cipher",
    category: "cryptography-security",
    complexity: { time: "O(n) keystream words", space: "O(1) fixed 1280-word state" },
    defaultInput: {
        key: [0x0f1e2d3c, 0x4b5a6978, 0x8796a5b4, 0xc3d2e1f0],
        iv: [0x12345678, 0x9abcdef0, 0x0fedcba9, 0x87654321],
        words: 5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "expand key and IV into the 1280-word table W",
        "split W into tables P and Q of 512 words each",
        "warm up 1024 steps, updating P then Q without output",
        "select P or Q by the step index modulo 1024",
        "update the selected word using g and the neighboring words",
        "combine the updated word with h to form one keystream word",
        "advance the step index and repeat for the requested length",
        "done: report the keystream and the final table window",
    ],
};

export default module;
