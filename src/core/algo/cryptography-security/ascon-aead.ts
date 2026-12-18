/**
 * ascon-aead.ts - Ascon-128 Authenticated Encryption
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ascon is the NIST lightweight-cryptography standard for authenticated
 * encryption. Every operation runs on one 320-bit state split into five 64-bit
 * words. A fixed permutation (a 5-bit S-box, five rotations, and a round
 * constant) is applied 12 times to initialize and finalize and 6 times per
 * absorbed block. Associated data is absorbed first, then the plaintext is
 * XORed in a rate of 8 bytes per block while the ciphertext is squeezed out.
 * A 16-byte tag authenticates the whole message.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n bytes of associated data plus plaintext
 *   Space: O(1) state plus O(n) ciphertext
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row of five cells shows the five 64-bit state words.
 *   - A second row shows the ciphertext bytes produced so far.
 *   - The final frame shows the 16-byte authentication tag.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MASK = (1n << 64n) - 1n;
const ROUND_CONSTANTS = [
    0xf0n,
    0xe1n,
    0xd2n,
    0xc3n,
    0xb4n,
    0xa5n,
    0x96n,
    0x87n,
    0x78n,
    0x69n,
    0x5an,
    0x4bn,
];
const IV = 0x80400c0600000000n;
const RATE = 8;

interface AsconInput {
    key?: number[];
    nonce?: number[];
    associatedData?: number[];
    plaintext?: number[];
}

function rotr(value: bigint, amount: bigint): bigint {
    return ((value >> amount) | (value << (64n - amount))) & MASK;
}

function bytesToWord(bytes: number[], offset: number, length: number): bigint {
    let word = 0n;
    for (let i = 0; i < length; i += 1) {
        word = (word << 8n) | BigInt((bytes[offset + i] ?? 0) & 0xff);
    }
    return word << BigInt(8 * (RATE - length));
}

function wordToBytes(word: bigint, length: number): number[] {
    const out: number[] = [];
    const shift = 8 * (RATE - length);
    for (let i = 0; i < length; i += 1) {
        out.push(Number((word >> BigInt(shift + 8 * (length - 1 - i))) & 0xffn));
    }
    return out;
}

function pad(length: number): bigint {
    return 0x80n << BigInt(8 * (RATE - 1 - length));
}

/** One Ascon permutation: round constant, 5-bit S-box, then the linear layer. */
function permute(state: bigint[], rounds: number): void {
    for (let round = 12 - rounds; round < 12; round += 1) {
        state[2] = (state[2] ?? 0n) ^ (ROUND_CONSTANTS[round] ?? 0n);
        let x0 = state[0] ?? 0n;
        let x1 = state[1] ?? 0n;
        let x2 = state[2] ?? 0n;
        let x3 = state[3] ?? 0n;
        let x4 = state[4] ?? 0n;
        x0 ^= x4;
        x4 ^= x3;
        x2 ^= x1;
        const t0 = ~x0 & MASK & x1;
        const t1 = ~x1 & MASK & x2;
        const t2 = ~x2 & MASK & x3;
        const t3 = ~x3 & MASK & x4;
        const t4 = ~x4 & MASK & x0;
        x0 ^= t1;
        x1 ^= t2;
        x2 ^= t3;
        x3 ^= t4;
        x4 ^= t0;
        x1 ^= x0;
        x0 ^= x4;
        x3 ^= x2;
        x2 = ~x2 & MASK;
        x0 ^= rotr(x0, 19n) ^ rotr(x0, 28n);
        x1 ^= rotr(x1, 61n) ^ rotr(x1, 39n);
        x2 ^= rotr(x2, 1n) ^ rotr(x2, 6n);
        x3 ^= rotr(x3, 10n) ^ rotr(x3, 17n);
        x4 ^= rotr(x4, 7n) ^ rotr(x4, 41n);
        state[0] = x0;
        state[1] = x1;
        state[2] = x2;
        state[3] = x3;
        state[4] = x4;
    }
}

function initialize(key: number[], nonce: number[]): bigint[] {
    const k0 = bytesToWord(key, 0, 8);
    const k1 = bytesToWord(key, 8, 8);
    const n0 = bytesToWord(nonce, 0, 8);
    const n1 = bytesToWord(nonce, 8, 8);
    const state = [IV, k0, k1, n0, n1];
    permute(state, 12);
    state[3] = (state[3] ?? 0n) ^ k0;
    state[4] = (state[4] ?? 0n) ^ k1;
    return state;
}

function absorbAssociatedData(state: bigint[], ad: number[]): void {
    let offset = 0;
    while (ad.length - offset >= RATE) {
        state[0] = (state[0] ?? 0n) ^ bytesToWord(ad, offset, RATE);
        permute(state, 6);
        offset += RATE;
    }
    const remaining = ad.length - offset;
    state[0] = (state[0] ?? 0n) ^ bytesToWord(ad, offset, remaining) ^ pad(remaining);
    permute(state, 6);
}

function finalize(state: bigint[], key: number[]): number[] {
    const k0 = bytesToWord(key, 0, 8);
    const k1 = bytesToWord(key, 8, 8);
    state[3] = (state[3] ?? 0n) ^ k0;
    state[4] = (state[4] ?? 0n) ^ k1;
    permute(state, 12);
    state[3] = (state[3] ?? 0n) ^ k0;
    state[4] = (state[4] ?? 0n) ^ k1;
    return [...wordToBytes(state[3] ?? 0n, 8), ...wordToBytes(state[4] ?? 0n, 8)];
}

/** Encrypt and authenticate with Ascon-128; returns the ciphertext and tag. */
export function asconEncrypt(
    key: number[],
    nonce: number[],
    ad: number[],
    plaintext: number[],
): { ciphertext: number[]; tag: number[] } {
    const state = initialize(key, nonce);
    if (ad.length > 0) {
        absorbAssociatedData(state, ad);
    }
    state[4] = (state[4] ?? 0n) ^ (1n << 63n);

    const ciphertext: number[] = [];
    let offset = 0;
    while (plaintext.length - offset >= RATE) {
        state[0] = (state[0] ?? 0n) ^ bytesToWord(plaintext, offset, RATE);
        ciphertext.push(...wordToBytes(state[0] ?? 0n, RATE));
        permute(state, 6);
        offset += RATE;
    }
    const remaining = plaintext.length - offset;
    state[0] = (state[0] ?? 0n) ^ bytesToWord(plaintext, offset, remaining);
    ciphertext.push(...wordToBytes(state[0] ?? 0n, remaining));
    state[0] = (state[0] ?? 0n) ^ pad(remaining);

    return { ciphertext, tag: finalize(state, key) };
}

/** Verify the tag and decrypt; returns null when authentication fails. */
export function asconDecrypt(
    key: number[],
    nonce: number[],
    ad: number[],
    ciphertext: number[],
    tag: number[],
): number[] | null {
    const state = initialize(key, nonce);
    if (ad.length > 0) {
        absorbAssociatedData(state, ad);
    }
    state[4] = (state[4] ?? 0n) ^ (1n << 63n);

    const plaintext: number[] = [];
    let offset = 0;
    while (ciphertext.length - offset >= RATE) {
        const cWord = bytesToWord(ciphertext, offset, RATE);
        plaintext.push(...wordToBytes((state[0] ?? 0n) ^ cWord, RATE));
        state[0] = cWord;
        permute(state, 6);
        offset += RATE;
    }
    const remaining = ciphertext.length - offset;
    if (remaining > 0) {
        const cWord = bytesToWord(ciphertext, offset, remaining);
        const mask = ((1n << BigInt(8 * remaining)) - 1n) << BigInt(8 * (RATE - remaining));
        plaintext.push(...wordToBytes(((state[0] ?? 0n) ^ cWord) & mask, remaining));
        state[0] = ((state[0] ?? 0n) & ~mask & MASK) | cWord;
    }
    state[0] = (state[0] ?? 0n) ^ pad(remaining);

    const expected = finalize(state, key);
    const valid = expected.length === tag.length && expected.every((byte, i) => byte === tag[i]);
    return valid ? plaintext : null;
}

function hex(value: number): string {
    return (value & 0xff).toString(16).toUpperCase().padStart(2, "0");
}

function stateCells(state: bigint[], output: number[], state0: EntityState): VisualEntity[] {
    const cells: VisualEntity[] = state.map((word, index) => ({
        id: `word-${index}`,
        type: "cell",
        label: `x${index} ${word.toString(16).padStart(16, "0").slice(0, 6)}`,
        value: Number(word & 0xffffn),
        state: index === 2 ? "comparing" : state0,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, word: index },
    }));
    output.forEach((byte, index) => {
        cells.push({
            id: `out-${index}`,
            type: "cell",
            label: hex(byte),
            value: byte,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, word: -1 },
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AsconInput | null) ?? {};
    const key =
        Array.isArray(task.key) && task.key.length >= 16
            ? task.key.slice(0, 16).map((v) => v & 0xff)
            : Array.from({ length: 16 }, (_, i) => i);
    const nonce =
        Array.isArray(task.nonce) && task.nonce.length >= 16
            ? task.nonce.slice(0, 16).map((v) => v & 0xff)
            : Array.from({ length: 16 }, (_, i) => 0xa0 + i);
    const ad = Array.isArray(task.associatedData)
        ? task.associatedData.map((v) => v & 0xff)
        : [1, 2, 3];
    const plaintext =
        Array.isArray(task.plaintext) && task.plaintext.length > 0
            ? task.plaintext.map((v) => v & 0xff)
            : [0x41, 0x53, 0x43, 0x4f, 0x4e, 0x21, 0x21, 0x21, 0x21, 0x21];

    const state = initialize(key, nonce);
    let step = 0;
    yield {
        stepNumber: step,
        entities: stateCells(state, [], "idle"),
        edges: [],
        description: `Ascon-128 initialized from a 128-bit key and nonce; the 320-bit state is five 64-bit words.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            rows: 2,
            cols: 5,
            phase: "init",
            blocks: 0,
            ciphertext: [],
            tag: [],
            verified: false,
        },
    };
    step += 1;

    if (ad.length > 0) {
        absorbAssociatedData(state, ad);
        yield {
            stepNumber: step,
            entities: stateCells(state, [], "visited"),
            edges: [],
            description: `Absorbed ${ad.length} byte(s) of associated data with 6-round permutations.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: {
                rows: 2,
                cols: 5,
                phase: "ad",
                blocks: 1,
                ciphertext: [],
                tag: [],
                verified: false,
            },
        };
        step += 1;
    }
    state[4] = (state[4] ?? 0n) ^ (1n << 63n);
    yield {
        stepNumber: step,
        entities: stateCells(state, [], "visited"),
        edges: [],
        description: "Set the domain-separation bit in x4 before absorbing the plaintext.",
        codeLineNumber: 2,
        layout: "grid",
        meta: {
            rows: 2,
            cols: 5,
            phase: "domain",
            blocks: 0,
            ciphertext: [],
            tag: [],
            verified: false,
        },
    };
    step += 1;

    const ciphertext: number[] = [];
    let offset = 0;
    while (plaintext.length - offset >= RATE) {
        state[0] = (state[0] ?? 0n) ^ bytesToWord(plaintext, offset, RATE);
        ciphertext.push(...wordToBytes(state[0] ?? 0n, RATE));
        permute(state, 6);
        offset += RATE;
        yield {
            stepNumber: step,
            entities: stateCells(state, ciphertext, "active"),
            edges: [],
            description: `Encrypted block ${offset / RATE}: squeezed 8 ciphertext bytes and permuted with 6 rounds.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                rows: 2,
                cols: 5,
                phase: "encrypt",
                blocks: offset / RATE,
                ciphertext: [...ciphertext],
                tag: [],
                verified: false,
            },
        };
        step += 1;
    }
    const remaining = plaintext.length - offset;
    state[0] = (state[0] ?? 0n) ^ bytesToWord(plaintext, offset, remaining);
    ciphertext.push(...wordToBytes(state[0] ?? 0n, remaining));
    state[0] = (state[0] ?? 0n) ^ pad(remaining);

    const tag = finalize(state, key);
    yield {
        stepNumber: step,
        entities: stateCells(state, ciphertext, "sorted"),
        edges: [],
        description: `Padded the last block and finalized with 12 rounds and the key; the tag is ${tag.map(hex).join(" ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            rows: 2,
            cols: 5,
            phase: "done",
            blocks: Math.ceil(plaintext.length / RATE),
            ciphertext,
            tag,
            verified: true,
        },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: stateCells(state, ciphertext, "sorted"),
        edges: [],
        description: `Output ${ciphertext.length} ciphertext byte(s) and the 16-byte tag ${tag.map(hex).join(" ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            rows: 2,
            cols: 5,
            phase: "output",
            blocks: Math.ceil(plaintext.length / RATE),
            ciphertext,
            tag,
            verified: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Ascon keeps one small state and repeatedly applies a single permutation to it. Absorbing XORs input into part of the state and squeezing reads that same part back out, so encryption and authentication come from the same primitive. Because the permutation is cheap and the state is only 320 bits, it suits constrained devices.",
        invariants: [
            "The state is always five 64-bit words, and each block touches only the first two during absorption at rate 8.",
            "Ciphertext equals the state word after XORing the plaintext, so XORing it back with the same state recovers the plaintext.",
            "The tag depends on the key, nonce, associated data, and every plaintext byte through the final permutation.",
        ],
        correctness:
            "Encryption and decryption perform identical state transitions until the plaintext is read, because the ciphertext is exactly the post-XOR state word. Decryption therefore reconstructs the same plaintext bytes and reaches the same final state, so the recomputed tag matches exactly when no byte was altered. Any change in associated data, ciphertext, or nonce propagates through the permutation and changes the tag with overwhelming probability.",
        complexityRationale:
            "Each byte is absorbed or squeezed once, and each 8-byte block costs a fixed 6-round permutation, while initialization and finalization cost a constant 12 rounds each. Time is linear in the message length and the state is constant size, leaving only the ciphertext for space.",
        uses: [
            "Authenticated encryption on microcontrollers and IoT radios",
            "Protecting sensor telemetry with limited memory and power",
            "The NIST lightweight cryptography standard for constrained devices",
        ],
        references: [
            "Dobraunig, Eichlseder, Mendel, Schlaffer, Ascon v1.2, NIST Lightweight Cryptography submission, 2021",
            "NIST SP 800-232, Ascon-Based Lightweight Cryptography Standards for Constrained Devices",
        ],
        workedExample:
            "With the default key, nonce, three bytes of associated data, and ten plaintext bytes, the first eight plaintext bytes are XORed into x0 and copied to the ciphertext before a 6-round permutation. The remaining two bytes plus the padding bit are absorbed, then 12 rounds and the key produce the 16-byte tag.",
    },
    id: "ascon-aead",
    name: "Ascon-128 Authenticated Encryption",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        key: Array.from({ length: 16 }, (_, i) => i),
        nonce: Array.from({ length: 16 }, (_, i) => 0xa0 + i),
        associatedData: [1, 2, 3],
        plaintext: [0x41, 0x53, 0x43, 0x4f, 0x4e, 0x21, 0x21, 0x21, 0x21, 0x21],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "load the key and nonce, permute 12 rounds, then mix in the key",
        "absorb each associated-data block with 6 rounds",
        "set the domain-separation bit",
        "for each plaintext block XOR it into the state, squeeze ciphertext, and permute",
        "pad the last block and finalize with 12 rounds and the key",
        "output the ciphertext and the 16-byte tag",
    ],
};

export default module;
