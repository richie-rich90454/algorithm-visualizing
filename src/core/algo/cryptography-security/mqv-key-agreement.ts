/**
 * mqv-key-agreement.ts - MQV Authenticated Key Agreement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MQV is a Diffie-Hellman variant with implicit authentication. Each party has
 * a long-term static key pair and a fresh ephemeral pair. The shared secret
 * combines both: each side scales the other's ephemeral-plus-static value by an
 * exponent built from its own ephemeral secret and a truncated version of its
 * own ephemeral public value. Only someone holding the right static key can
 * produce a matching product, so the secret is authenticated without extra
 * signatures. This toy uses a small multiplicative group modulo a prime.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log q) modular multiplications per shared secret
 *   Space: O(1) beyond the stored keys
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the public values, the derived exponents, and the shared secret.
 *   - The last frame reports whether both sides agreed.
 *   - meta carries q, the truncation width l, and the two computed secrets.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MqvInput {
    a?: number;
    b?: number;
    rA?: number;
    rB?: number;
}

const P = 1009;

function factorDistinct(value: number): number[] {
    const factors: number[] = [];
    let remaining = value;
    for (let d = 2; d * d <= remaining; d += 1) {
        if (remaining % d === 0) {
            factors.push(d);
            while (remaining % d === 0) {
                remaining /= d;
            }
        }
    }
    if (remaining > 1) {
        factors.push(remaining);
    }
    return factors;
}

function powMod(base: number, exponent: number, modulus: number): number {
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

const Q = P - 1;

/** Smallest primitive root modulo P, found deterministically. */
function primitiveRoot(): number {
    const factors = factorDistinct(Q);
    for (let g = 2; g < P; g += 1) {
        if (factors.every((factor) => powMod(g, Q / factor, P) !== 1)) {
            return g;
        }
    }
    return 2;
}

const G = primitiveRoot();
const L = Math.floor(Q.toString(2).length / 2);

function bar(value: number): number {
    const mask = 2 ** L;
    return (value % mask) + mask;
}

interface MqvResult {
    A: number;
    B: number;
    RA: number;
    RB: number;
    sA: number;
    sB: number;
    kA: number;
    kB: number;
    agreed: boolean;
}

/** Compute both sides of the exchange independently. */
export function mqvShared(a: number, b: number, rA: number, rB: number): MqvResult {
    const A = powMod(G, a, P);
    const B = powMod(G, b, P);
    const RA = powMod(G, rA, P);
    const RB = powMod(G, rB, P);
    const sA = (((rA + bar(RA) * a) % Q) + Q) % Q;
    const sB = (((rB + bar(RB) * b) % Q) + Q) % Q;
    const baseA = (RB * powMod(B, bar(RB), P)) % P;
    const baseB = (RA * powMod(A, bar(RA), P)) % P;
    const kA = powMod(baseA, sA, P);
    const kB = powMod(baseB, sB, P);
    return { A, B, RA, RB, sA, sB, kA, kB, agreed: kA === kB };
}

function makeBars(values: number[], labels: string[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `val-${index}`,
        type: "bar",
        label: `${labels[index]}: ${value}`,
        value,
        state: (index === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: labels[index] ?? "" },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MqvInput | null) ?? {};
    const a = ((typeof task.a === "number" ? task.a : 137) % Q + Q) % Q;
    const b = ((typeof task.b === "number" ? task.b : 211) % Q + Q) % Q;
    const rA = ((typeof task.rA === "number" ? task.rA : 73) % Q + Q) % Q;
    const rB = ((typeof task.rB === "number" ? task.rB : 91) % Q + Q) % Q;
    const result = mqvShared(a, b, rA, rB);
    const labels = ["A", "B", "RA", "RB", "sA", "sB", "shared"];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars([0, 0, 0, 0, 0, 0, 0], labels, -1),
        edges: [],
        description: `MQV over the multiplicative group mod ${P} of order ${Q}; primitive root g = ${G}, truncation width l = ${L}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { p: P, q: Q, g: G, l: L, a, b, rA, rB, kA: 0, kB: 0, agreed: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([result.A, result.B, result.RA, result.RB, 0, 0, 0], labels, 0),
        edges: [],
        description: `Public values: A = ${result.A}, B = ${result.B}, RA = ${result.RA}, RB = ${result.RB}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { p: P, q: Q, g: G, l: L, a, b, rA, rB, kA: 0, kB: 0, agreed: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([result.A, result.B, result.RA, result.RB, result.sA, 0, result.kA], labels, 4),
        edges: [],
        description: `A computes sA = (rA + bar(RA) * a) mod q = ${result.sA} and shared = ${result.kA}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { p: P, q: Q, g: G, l: L, a, b, rA, rB, kA: result.kA, kB: 0, agreed: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([result.A, result.B, result.RA, result.RB, result.sA, result.sB, result.kA], labels, 5),
        edges: [],
        description: `B computes sB = (rB + bar(RB) * b) mod q = ${result.sB} and shared = ${result.kB}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { p: P, q: Q, g: G, l: L, a, b, rA, rB, kA: result.kA, kB: result.kB, agreed: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([result.A, result.B, result.RA, result.RB, result.sA, result.sB, result.kA], labels, 6),
        edges: [],
        description: result.agreed
            ? `Both sides derive ${result.kA}; the keys agree and are implicitly authenticated.`
            : `Mismatch: A derived ${result.kA} but B derived ${result.kB}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { p: P, q: Q, g: G, l: L, a, b, rA, rB, kA: result.kA, kB: result.kB, agreed: result.agreed },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Plain Diffie-Hellman lets two strangers agree on a secret but says nothing about who they are. MQV folds each party's static key into the exponent: the shared value is (RB * B^bar(RB))^(rA + bar(RA)a). The static key authenticates the ephemeral exchange, and the truncated hash of the ephemeral public key stops an attacker from forcing a predictable exponent.",
        invariants: [
            "Each party's exponent combines its ephemeral secret with its static secret scaled by bar of its ephemeral public value.",
            "The base seen by A is B's ephemeral value times B's static value raised to bar(RB).",
            "Both sides compute g raised to the same symmetric product of two exponents.",
        ],
        correctness:
            "A's shared value is g^((rB + bar(RB)b)(rA + bar(RA)a)) and B's is g^((rA + bar(RA)a)(rB + bar(RB)b)). Multiplication in the exponent is commutative, so the two are equal whenever both parties use matching public values. An attacker who does not know a or b cannot form the same product, which is the implicit authentication.",
        complexityRationale:
            "Each side performs a handful of modular exponentiations whose cost is logarithmic in the exponent, so time is O(log q) multiplications. Only a constant number of group elements and integers are stored.",
        uses: [
            "Authenticated key exchange in standards such as ANSI X9.63 and IEEE 1363",
            "Pairing a long-term identity key with a fresh session key",
            "A lower-message-count alternative to signature-based key exchange",
        ],
        references: [
            "Law, Menezes, Qu, Solinas, Vanstone, An Efficient Protocol for Authenticated Key Agreement, 2003",
            "Menezes, Qu, Vanstone, Some New Key Agreement Protocols Providing Implicit Authentication, 1995",
        ],
        workedExample:
            "With a = 137, b = 211, rA = 73, rB = 91, both parties first publish A, B, RA, RB. A then forms sA from rA and its own static secret, and raises (RB * B^bar(RB)) to it. B forms sB symmetrically. The exponents multiply to the same integer, so both bars for the shared secret read the same value in the last frame.",
    },
    id: "mqv-key-agreement",
    name: "MQV Key Agreement (Toy Group)",
    category: "cryptography-security",
    complexity: { time: "O(log q)", space: "O(1)" },
    defaultInput: { a: 137, b: 211, rA: 73, rB: 91 },
    visualType: "array",
    run,
    pseudocode: [
        "fix a prime p, a group order q, and a generator g",
        "each party publishes static A = g^a and ephemeral RA = g^rA",
        "define bar(X) as X truncated to l bits plus 2^l; A computes sA = (rA + bar(RA) * a) mod q",
        "B computes sB = (rB + bar(RB) * b) mod q",
        "A computes (RB * B^bar(RB))^sA; B computes (RA * A^bar(RA))^sB; done: both values agree, giving an authenticated shared secret",
    ],
};

export default module;
