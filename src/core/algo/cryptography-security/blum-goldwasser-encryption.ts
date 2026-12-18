/**
 * blum-goldwasser-encryption.ts - Blum-Goldwasser Probabilistic Public-Key Encryption
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Blum-Goldwasser encrypts a bit string with the Blum Blum Shub generator.
 * The modulus is n = p * q with p and q both 3 mod 4, and the seed is a
 * quadratic residue x0. Each plaintext bit is XORed with the least significant
 * bit of x_i = x_{i-1}^2 mod n, and the final state x_m is sent along with the
 * ciphertext. The holder of the factorization recovers x0 by taking square
 * roots modulo p and q and recombining with the Chinese remainder theorem, then
 * regenerates the keystream. Security rests on distinguishing quadratic
 * residues modulo n without the factors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m) modular squarings for m plaintext bits
 *   Space: O(m) for the bit array and ciphertext
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds message bits, row 1 the keystream bits, row 2 the ciphertext.
 *   - The current bit column is highlighted; finished columns are green.
 *   - meta carries n, the running state x, and the final transmitted state.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BlumGoldwasserInput {
    bits?: number[];
    p?: number;
    q?: number;
    seed?: number;
}

function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let value = ((base % modulus) + modulus) % modulus;
    let power = exponent;
    while (power > 0) {
        if (power & 1) {
            result = (result * value) % modulus;
        }
        value = (value * value) % modulus;
        power = Math.floor(power / 2);
    }
    return result;
}

function modInverse(value: number, modulus: number): number {
    let a = ((value % modulus) + modulus) % modulus;
    let b = modulus;
    let x0 = 1;
    let x1 = 0;
    while (b !== 0) {
        const quotient = Math.floor(a / b);
        [a, b] = [b, a - quotient * b];
        [x0, x1] = [x1, x0 - quotient * x1];
    }
    return ((x0 % modulus) + modulus) % modulus;
}

/** Square root modulo a prime p = 3 mod 4, returning the quadratic-residue root. */
function sqrtModPrime(value: number, prime: number): number {
    return modPow(value, (prime + 1) / 4, prime);
}

function crt(residueP: number, p: number, residueQ: number, q: number): number {
    const n = p * q;
    const difference = (((residueQ - residueP) % q) + q) % q;
    const t = (difference * modInverse(p % q, q)) % q;
    return (residueP + p * t) % n;
}

/** Encrypt bits; the transmitted state is x_m after m squarings. */
export function bgEncrypt(
    bits: number[],
    n: number,
    seed: number,
): { ciphertext: number[]; finalState: number; initialState: number } {
    let x = (seed * seed) % n;
    const initialState = x;
    const ciphertext: number[] = [];
    for (const bit of bits) {
        x = (x * x) % n;
        ciphertext.push((bit & 1) ^ (x & 1));
    }
    return { ciphertext, finalState: x, initialState };
}

/** Recover the initial state from the final state using the factorization. */
export function bgRecoverState(finalState: number, p: number, q: number, count: number): number {
    let x = finalState;
    for (let i = 0; i < count; i += 1) {
        const rootP = sqrtModPrime(x % p, p);
        const rootQ = sqrtModPrime(x % q, q);
        x = crt(rootP, p, rootQ, q);
    }
    return x;
}

/** Decrypt by recovering the seed and regenerating the keystream. */
export function bgDecrypt(
    ciphertext: number[],
    finalState: number,
    p: number,
    q: number,
): number[] {
    const n = p * q;
    let x = bgRecoverState(finalState, p, q, ciphertext.length);
    return ciphertext.map((value) => {
        x = (x * x) % n;
        return (value ^ (x & 1)) & 1;
    });
}

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState,
): VisualEntity {
    return {
        id: `bit-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function makeCells(
    bits: number[],
    stream: number[],
    cipher: number[],
    current: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < bits.length; i += 1) {
        const state: EntityState =
            done || i < current ? "sorted" : i === current ? "active" : "idle";
        const revealed = done || i <= current;
        entities.push(cell(0, i, String(bits[i] ?? 0), bits[i] ?? 0, state));
        entities.push(cell(1, i, revealed ? String(stream[i] ?? 0) : "?", stream[i] ?? -1, state));
        entities.push(cell(2, i, revealed ? String(cipher[i] ?? 0) : "?", cipher[i] ?? -1, state));
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BlumGoldwasserInput | null) ?? {};
    const p = typeof task.p === "number" && task.p > 2 ? task.p : 11;
    const q = typeof task.q === "number" && task.q > 2 ? task.q : 19;
    const n = p * q;
    const seed = typeof task.seed === "number" && task.seed > 1 ? task.seed % n : 7;
    const bits =
        Array.isArray(task.bits) && task.bits.length > 0
            ? task.bits.map((b) => b & 1)
            : [1, 0, 1, 1, 0, 0, 1, 0, 1, 1];

    let x = (seed * seed) % n;
    const stream: number[] = [];
    const cipher: number[] = [];
    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(bits, stream, cipher, -1, false),
        edges: [],
        description: `Blum-Goldwasser over n = ${p} * ${q} = ${n} with quadratic-residue seed ${seed}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            rows: 3,
            cols: bits.length,
            n,
            p,
            q,
            x,
            processed: 0,
            finalState: x,
            recovered: [],
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(bits, stream, cipher, -1, false),
        edges: [],
        description: `Pick quadratic-residue seed ${seed} and set x0 = seed^2 mod n = ${x}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            rows: 3,
            cols: bits.length,
            n,
            p,
            q,
            x,
            processed: 0,
            finalState: x,
            recovered: [],
        },
    };
    step += 1;

    for (let i = 0; i < bits.length; i += 1) {
        x = (x * x) % n;
        const keyBit = x & 1;
        stream.push(keyBit);
        cipher.push((bits[i] ?? 0) ^ keyBit);
        yield {
            stepNumber: step,
            entities: makeCells(bits, stream, cipher, i, false),
            edges: [],
            description: `Bit ${i}: square x to ${x}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                rows: 3,
                cols: bits.length,
                n,
                p,
                q,
                x,
                processed: i + 1,
                finalState: x,
                recovered: [],
            },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeCells(bits, stream, cipher, i, false),
            edges: [],
            description: `Bit ${i}: XOR message ${bits[i]} with low bit ${keyBit} gives ciphertext ${cipher[i]}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                rows: 3,
                cols: bits.length,
                n,
                p,
                q,
                x,
                processed: i + 1,
                finalState: x,
                recovered: [],
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(bits, stream, cipher, bits.length, false),
        edges: [],
        description: `Transmit ${cipher.length} ciphertext bits and the final state x_m = ${x}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            rows: 3,
            cols: bits.length,
            n,
            p,
            q,
            x,
            processed: bits.length,
            finalState: x,
            recovered: [],
        },
    };
    step += 1;

    const recoveredSeedState = bgRecoverState(x, p, q, cipher.length);
    yield {
        stepNumber: step,
        entities: makeCells(bits, stream, cipher, bits.length, false),
        edges: [],
        description: `Recover x0 by taking square roots modulo ${p} and ${q}: ${recoveredSeedState}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            rows: 3,
            cols: bits.length,
            n,
            p,
            q,
            x,
            processed: bits.length,
            finalState: x,
            recovered: [],
            recoveredSeedState,
        },
    };
    step += 1;

    const recovered = bgDecrypt(cipher, x, p, q);
    yield {
        stepNumber: step,
        entities: makeCells(bits, stream, cipher, bits.length, true),
        edges: [],
        description: `Regenerate the keystream from x0 and XOR it away to recover ${recovered.join("")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: 3,
            cols: bits.length,
            n,
            p,
            q,
            x,
            processed: bits.length,
            finalState: x,
            recovered,
            recoveredSeedState,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(bits, stream, cipher, bits.length, true),
        edges: [],
        description: `Done: recovered bit string ${recovered.join("")}${recovered.join("") === bits.join("") ? " matches the message." : " differs from the message."}`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            rows: 3,
            cols: bits.length,
            n,
            p,
            q,
            x,
            processed: bits.length,
            finalState: x,
            recovered,
            recoveredSeedState,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Blum Blum Shub turns squaring modulo a composite into a pseudorandom bit generator whose next bit is hard to predict without the factors. Blum-Goldwasser uses those bits as a one-time pad: XOR the message with the stream and send only the last internal state. Someone holding p and q can unwind the squaring with square roots and rebuild the whole stream, while everyone else faces the quadratic-residue problem.",
        invariants: [
            "Every state x_i is a quadratic residue modulo n and x_i = x_{i-1}^2 mod n.",
            "The ciphertext bit is the plaintext bit XOR the least significant bit of x_i.",
            "The principal square roots modulo p and q recombine to the unique quadratic-residue root.",
        ],
        correctness:
            "Because p and q are 3 mod 4, raising a residue to (p+1)/4 gives a square root that is itself a residue. Combining the roots modulo p and q with the Chinese remainder theorem gives the unique residue root of x_i, which must be x_{i-1}. Repeating m times recovers x0 exactly, so regenerating the stream reproduces every keystream bit and XORing again restores the plaintext.",
        complexityRationale:
            "Each plaintext bit costs one modular squaring, and decryption costs a constant number of modular exponentiations per bit, so both are linear in m. The bit vectors and ciphertext are each m entries, giving O(m) space.",
        uses: [
            "Probabilistic public-key encryption with a security reduction to quadratic residuosity",
            "A teaching example of a stream cipher built from a number-theoretic generator",
            "Demonstrating how decryption can exploit a factorization trapdoor",
        ],
        references: [
            "Blum and Goldwasser, An Efficient Probabilistic Public-Key Encryption Scheme Which Hides All Partial Information, CRYPTO 1984",
            "Blum, Blum, and Shub, A Simple Unpredictable Pseudo-Random Number Generator, SIAM Journal on Computing, 1986",
        ],
        workedExample:
            "With p = 11, q = 19, n = 209, and seed 7, the initial residue is 49. Squaring gives 104, whose low bit is 0, so the first plaintext bit passes through unchanged; squaring again gives 155, whose low bit is 1, flipping the second bit. Sending the final state lets the owner of 11 and 19 take square roots and replay the same bits.",
    },
    id: "blum-goldwasser-encryption",
    name: "Blum-Goldwasser Encryption",
    category: "cryptography-security",
    complexity: { time: "O(m)", space: "O(m)" },
    defaultInput: { bits: [1, 0, 1, 1, 0, 0, 1, 0, 1, 1], p: 11, q: 19, seed: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose primes p and q that are 3 mod 4 and set n = p * q",
        "pick a quadratic-residue seed and set x0 = seed^2 mod n",
        "for each message bit, replace x by x^2 mod n",
        "XOR the message bit with the least significant bit of x",
        "transmit the ciphertext bits and the final state x_m",
        "recover x0 by taking square roots modulo p and q",
        "regenerate the keystream and XOR to recover the message",
        "done: report the recovered bit string",
    ],
};

export default module;
