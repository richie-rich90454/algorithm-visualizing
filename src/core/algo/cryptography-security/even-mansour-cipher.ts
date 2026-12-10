/**
 * even-mansour-cipher.ts - Iterated Even-Mansour Cipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Even-Mansour construction turns a public permutation into a block
 * cipher by wrapping it with secret key whitening. One round is
 * c = P(m xor k0) xor k1. Iterating r rounds with r+1 round keys strengthens
 * it: each round xors a key, applies the fixed permutation, and xors the next
 * key. Its simplicity makes the security argument clean, and it is the basis
 * of many modern designs. This module uses an 8-bit block and a public
 * bit-rotation, so it is a teaching model only.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds) key xors and permutations per block
 *   Space: O(rounds) for the round trace
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Eight bars show the bits of the current 8-bit state, most significant first.
 *   - Bits changed by the current operation are highlighted.
 *   - The final frame shows the ciphertext bits.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Public permutation on 8-bit blocks: rotate the bits left by three. */
export function publicPermutation(value: number): number {
    const v = value & 0xff;
    return ((v << 3) | (v >>> 5)) & 0xff;
}

export interface EvenMansourRound {
    round: number;
    before: number;
    afterKey1: number;
    afterPermutation: number;
    afterKey2: number;
}

export interface EvenMansourResult {
    plaintext: number;
    keys: number[];
    ciphertext: number;
    rounds: EvenMansourRound[];
}

/** Encrypt one 8-bit block with the iterated Even-Mansour construction. */
export function evenMansourEncrypt(plaintext: number, keys: number[], rounds: number): EvenMansourResult {
    const trace: EvenMansourRound[] = [];
    let state = plaintext & 0xff;
    const usedRounds = Math.max(1, Math.floor(rounds));
    for (let round = 0; round < usedRounds; round += 1) {
        const before = state;
        const afterKey1 = (before ^ (keys[round] ?? 0)) & 0xff;
        const afterPermutation = publicPermutation(afterKey1);
        const afterKey2 = (afterPermutation ^ (keys[round + 1] ?? 0)) & 0xff;
        trace.push({ round, before, afterKey1, afterPermutation, afterKey2 });
        state = afterKey2;
    }
    return { plaintext: plaintext & 0xff, keys: keys.slice(0, usedRounds + 1), ciphertext: state, rounds: trace };
}

function makeBits(value: number, previous: number | null, state: EntityState): VisualEntity[] {
    return Array.from({ length: 8 }, (_, index) => {
        const bit = (value >>> (7 - index)) & 1;
        const changed = previous !== null && bit !== ((previous >>> (7 - index)) & 1);
        return {
            id: `bit-${index}`,
            type: "bar" as const,
            label: `${bit}`,
            value: bit,
            state: changed ? "comparing" : state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { position: 7 - index, bit, changed },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { plaintext?: number; keys?: number[]; rounds?: number } | null) ?? {};
    const plaintext = Math.floor(Number(task.plaintext ?? 0x5a)) & 0xff;
    const keyList = Array.isArray(task.keys) && task.keys.length > 0
        ? task.keys.map((key) => Math.floor(Number(key)) & 0xff)
        : [0x12, 0x34, 0x56];
    const rounds = Math.min(4, Math.max(1, Math.floor(Number(task.rounds ?? 2)) || 2));
    const keys = Array.from({ length: rounds + 1 }, (_, index) => keyList[index] ?? 0);
    const result = evenMansourEncrypt(plaintext, keys, rounds);
    const base = { plaintext, keys, ciphertext: result.ciphertext, rounds };

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBits(plaintext, null, "idle"),
        edges: [],
        description: `Start from plaintext ${plaintext} (0x${plaintext.toString(16).padStart(2, "0")}) with ${rounds} round(s).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, round: 0, phase: "setup" },
    };

    for (const entry of result.rounds) {
        yield {
            stepNumber: step++,
            entities: makeBits(entry.before, null, "active"),
            edges: [],
            description: `Round ${entry.round + 1} begins with state ${entry.before}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { ...base, round: entry.round, phase: "round" },
        };
        yield {
            stepNumber: step++,
            entities: makeBits(entry.afterKey1, entry.before, "comparing"),
            edges: [],
            description: `Xor round key k${entry.round} = ${keys[entry.round]}: state ${entry.afterKey1}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { ...base, round: entry.round, phase: "key-one", key: keys[entry.round] ?? 0 },
        };
        yield {
            stepNumber: step++,
            entities: makeBits(entry.afterPermutation, entry.afterKey1, "comparing"),
            edges: [],
            description: `Apply the public permutation (rotate left by three): state ${entry.afterPermutation}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { ...base, round: entry.round, phase: "permutation" },
        };
        yield {
            stepNumber: step++,
            entities: makeBits(entry.afterKey2, entry.afterPermutation, "comparing"),
            edges: [],
            description: `Xor round key k${entry.round + 1} = ${keys[entry.round + 1]}: state ${entry.afterKey2}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...base, round: entry.round, phase: "key-two", key: keys[entry.round + 1] ?? 0 },
        };
    }

    yield {
        stepNumber: step,
        entities: makeBits(result.ciphertext, null, "sorted"),
        edges: [],
        description: `Done: ciphertext ${result.ciphertext} (0x${result.ciphertext.toString(16).padStart(2, "0")}).`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...base, round: rounds, phase: "done" },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A public permutation alone cannot hide anything, because anyone can compute and invert it. Even-Mansour hides it by mixing in secret keys before and after every application: xor a key, shuffle with the public permutation, xor another key. The keys are what an attacker does not know, and the permutation gives cheap nonlinear-looking diffusion.",
        invariants: [
            "Every state stays an 8-bit value and every operation is reversible given the keys.",
            "The public permutation is a bijection, so it neither creates nor destroys information.",
            "With fixed keys the whole construction is a bijection on 256 block values.",
        ],
        correctness:
            "Decryption runs the rounds backward: xor the last key, apply the inverse permutation, xor the first key, and repeat. Because xor is its own inverse and the permutation has an inverse, each round is undone exactly, so decryption restores the plaintext. The tests check that the permutation is a bijection over all 256 values and compare the ciphertext against an independently written reference.",
        complexityRationale:
            "Each round performs two key xors and one permutation on a constant-size block, so encryption costs O(rounds) time. Storing the per-round trace costs O(rounds) space.",
        uses: [
            "The theoretical basis for keyed sponge and tweakable block ciphers",
            "Teaching provable-security arguments for block ciphers",
            "A building block in lightweight cipher design",
        ],
        references: [
            "Even and Mansour, A Construction of a Cipher from a Single Pseudorandom Permutation, 1991",
            "Bogdanov, Knudsen, Leander, Standaert, Steinberger, and Tischhauser, Key-Alternating Ciphers, 2014",
        ],
        workedExample:
            "With plaintext 90, keys 18 and 52, and one round, xor 18 gives 72, the rotation gives 66, and xor 52 gives 118. The same keys applied backward recover 90.",
    },
    id: "even-mansour-cipher",
    name: "Even-Mansour Cipher",
    category: "cryptography-security",
    complexity: { time: "O(rounds)", space: "O(rounds)" },
    defaultInput: { plaintext: 90, keys: [18, 52, 86], rounds: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "choose a public permutation P, round keys, and set the state to the plaintext",
        "for each round r from zero to r minus one",
        "xor the state with round key kr",
        "apply the public permutation P to the state",
        "xor the result with round key kr plus one",
        "done: return the final state as the ciphertext",
    ],
};

export default module;
