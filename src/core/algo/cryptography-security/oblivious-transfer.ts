/**
 * oblivious-transfer.ts - 1-out-of-2 Oblivious Transfer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sender holds two messages m0 and m1. A receiver holds a choice bit b and
 * must learn m_b while the sender learns nothing about b. The classic
 * Even-Goldreich-Micali construction uses RSA: the receiver blinds its random
 * key with the choice bit, the sender "decrypts" the blinded value twice, and
 * each message is masked with one of the two results. Only the result matching
 * b equals the receiver's key, so only one message can be unmasked.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) modular multiplications per exponentiation
 *   Space: O(1) beyond the fixed-size key and message slots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Seven bars show m0, m1, k0, k1, c0, c1, and the recovered message.
 *   - A slot is yellow while the party that owns it computes it.
 *   - The recovered slot turns green once the protocol finishes.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Toy RSA parameters chosen so that e * d = 1 modulo phi(n). */
const P = 11;
const Q = 17;
const N = P * Q;
const PHI = (P - 1) * (Q - 1);
const E = 7;
const D = 23;
/** Fixed receiver randomness keeps every run deterministic. */
const K = 42;

/** Fast modular exponentiation by repeated squaring. */
function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = ((base % modulus) + modulus) % modulus;
    let e = exponent;
    while (e > 0) {
        if (e % 2 === 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e = Math.floor(e / 2);
    }
    return result;
}

const SLOT_NAMES = ["m0", "m1", "k0", "k1", "c0", "c1", "m_b"];

/** Build the seven protocol slots, marking the active one. */
function makeBars(values: number[], known: boolean[], active: number): VisualEntity[] {
    return SLOT_NAMES.map((name, index) => {
        const isKnown = known[index] ?? false;
        const state: EntityState =
            index === active ? "active" : index === 6 && isKnown ? "sorted" : isKnown ? "visited" : "idle";
        return {
            id: `slot-${index}`,
            type: "bar" as const,
            label: isKnown ? `${name}=${values[index]}` : name,
            value: isKnown ? (values[index] ?? 0) : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { name, known: isKnown },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { m0?: number; m1?: number; choice?: number } | null) ?? {};
    const m0 = Math.abs(Math.floor(task.m0 ?? 17)) % N;
    const m1 = Math.abs(Math.floor(task.m1 ?? 99)) % N;
    const b = task.choice === 1 ? 1 : 0;

    const values = [m0, m1, 0, 0, 0, 0, 0];
    const known = [true, true, false, false, false, false, false];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(values, known, -1),
        edges: [],
        description: `Sender holds m0=${m0} and m1=${m1}; receiver's private choice is b=${b}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n: N, e: E, k: K, b, m0, m1, v: 0 },
    };
    step += 1;

    const v = (modPow(K, E, N) + b) % N;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, -1),
        edges: [],
        description: `Receiver sends the blinded value v = (k^e + b) mod n = ${v}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n: N, e: E, k: K, b, m0, m1, v },
    };
    step += 1;

    const k0 = modPow(v, D, N);
    values[2] = k0;
    known[2] = true;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, 2),
        edges: [],
        description: `Sender computes k0 = v^d mod n = ${k0}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n: N, b: -1, k0, v },
    };
    step += 1;

    const k1 = modPow((v - 1 + N) % N, D, N);
    values[3] = k1;
    known[3] = true;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, 3),
        edges: [],
        description: `Sender computes k1 = (v - 1)^d mod n = ${k1}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { n: N, k1, v },
    };
    step += 1;

    const c0 = (m0 + k0) % N;
    const c1 = (m1 + k1) % N;
    values[4] = c0;
    values[5] = c1;
    known[4] = true;
    known[5] = true;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, 4),
        edges: [],
        description: `Sender returns c0 = m0 + k0 mod n = ${c0} and c1 = m1 + k1 mod n = ${c1}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n: N, c0, c1 },
    };
    step += 1;

    const k = modPow((v - b + N) % N, D, N);
    const recovered = ((b === 0 ? c0 : c1) - k + N * N) % N;
    values[6] = recovered;
    known[6] = true;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, 6),
        edges: [],
        description: `Receiver unmaskes c${b} with v^d mod n = ${k} and recovers m${b} = ${recovered}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n: N, b, k, recovered },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, known, -1),
        edges: [],
        description: `Transfer complete: receiver learned m${b} and the sender never learned b.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n: N, b, recovered, other: b === 0 ? m1 : m0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The receiver hides its choice inside an RSA blind: it raises a random key to the public exponent and adds b. The sender decrypts that value and also the value one less, producing two candidate keys. Exactly one candidate equals the receiver's random key, and the choice bit decides which one, but both candidates look equally random to the sender.",
        invariants: [
            "Exactly one of k0 and k1 equals the receiver's random key k.",
            "The sender's view, v, is independent of b because k is uniform.",
            "The receiver can unmask only the ciphertext indexed by b.",
        ],
        correctness:
            "If b is 0 then v equals k^e mod n, so v^d equals k and (v-1)^d is unrelated to k. If b is 1 then v-1 equals k^e mod n, so (v-1)^d equals k and v^d is unrelated. Therefore c_b minus k returns m_b modulo n, while the other ciphertext stays masked by an unknown key.",
        complexityRationale:
            "Each party performs two modular exponentiations. Exponentiation by repeated squaring uses O(log d) modular multiplications on numbers of O(log n) bits, and only a constant number of values are stored.",
        uses: [
            "Secure multi-party computation building blocks",
            "Private information retrieval and password-hardening protocols",
            "Foundation for oblivious transfer extension",
        ],
        references: [
            "Even, Goldreich, and Micali, A Randomized Protocol for Signing Contracts, 1985",
            "Rabin, How to Exchange Secrets by Oblivious Transfer, 1981",
            "Wikipedia, Oblivious transfer",
        ],
        workedExample:
            "With n=187, e=7, d=23, k=42 and b=0, v=42^7 mod 187=15. The sender gets k0=15^23 mod 187=42 and k1=14^23 mod 187=159. Only k0 matches the receiver's key, so only c0 can be unmasked; with b=1 the roles swap and v=16.",
    },
    id: "oblivious-transfer",
    name: "1-out-of-2 Oblivious Transfer",
    category: "cryptography-security",
    complexity: { time: "O(log n) per exponentiation", space: "O(1)" },
    defaultInput: { m0: 17, m1: 99, choice: 0 },
    visualType: "array",
    run,
    pseudocode: [
        "receiver picks a random k and sends v = (k^e + b) mod n",
        "sender receives v and knows only the public exponent e",
        "sender computes k0 = v^d mod n",
        "sender computes k1 = (v - 1)^d mod n",
        "sender sends c0 = m0 + k0 mod n and c1 = m1 + k1 mod n",
        "receiver recovers m_b = c_b - v^d mod n",
        "done: the sender learns nothing of b and the receiver learns only m_b",
    ],
};

export default module;
