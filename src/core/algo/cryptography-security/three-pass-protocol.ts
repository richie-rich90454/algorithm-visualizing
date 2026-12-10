/**
 * three-pass-protocol.ts - Three-Pass Protocol (Shamir No-Key Exchange)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The three-pass protocol lets two parties exchange a secret without ever
 * sharing a key, provided their encryption functions commute and each party
 * can undo its own layer. Alice encrypts with her key, Bob adds his, Alice
 * strips hers, and Bob strips his, leaving the plaintext. This module models
 * it with a toy commutative cipher: multiplication by an invertible key
 * modulo a prime. It is a teaching model, not a secure system.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log modulus) for each modular inverse, O(1) passes
 *   Space: O(1) for the transmitted values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Five bars show the message and the four transmitted values in order.
 *   - The value on the wire in the current pass is highlighted.
 *   - The final frame confirms the recovered value equals the message.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Extended Euclid modular inverse; returns 0 when the value is not invertible. */
export function modInverse(value: number, modulus: number): number {
    let oldR = modulus;
    let r = ((value % modulus) + modulus) % modulus;
    let oldT = 0;
    let t = 1;
    while (r !== 0) {
        const q = Math.floor(oldR / r);
        [oldR, r] = [r, oldR - q * r];
        [oldT, t] = [t, oldT - q * t];
    }
    if (oldR !== 1) return 0;
    return ((oldT % modulus) + modulus) % modulus;
}

/** Toy commutative encryption: multiply by the key modulo the prime. */
export function encrypt(value: number, key: number, modulus: number): number {
    return (((value * key) % modulus) + modulus) % modulus;
}

/** Undo encryption by multiplying with the modular inverse of the key. */
export function decrypt(value: number, key: number, modulus: number): number {
    return encrypt(value, modInverse(key, modulus), modulus);
}

export interface ThreePassResult {
    modulus: number;
    message: number;
    aliceKey: number;
    bobKey: number;
    passes: number[];
    recovered: number;
    matched: boolean;
}

/** Run the four passes of the protocol and return every transmitted value. */
export function threePass(message: number, aliceKey: number, bobKey: number, modulus: number): ThreePassResult {
    const m = ((message % modulus) + modulus) % modulus;
    const first = encrypt(m, aliceKey, modulus);
    const second = encrypt(first, bobKey, modulus);
    const third = decrypt(second, aliceKey, modulus);
    const fourth = decrypt(third, bobKey, modulus);
    return {
        modulus,
        message: m,
        aliceKey,
        bobKey,
        passes: [first, second, third, fourth],
        recovered: fourth,
        matched: fourth === m,
    };
}

const SLOT_LABELS = ["message m", "A = m*a", "B = A*b", "C = B/a", "D = C/b"];

function makeBars(result: ThreePassResult, revealed: number): VisualEntity[] {
    const values = [result.message, ...result.passes];
    return values.map((value, index) => {
        const shown = index <= revealed;
        const state: EntityState = index === revealed ? "active" : shown ? "visited" : "idle";
        return {
            id: `pass-${index}`,
            type: "bar" as const,
            label: shown ? `${SLOT_LABELS[index]} = ${value}` : SLOT_LABELS[index] ?? "",
            value: shown ? value : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, revealed: shown },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { modulus?: number; message?: number; aliceKey?: number; bobKey?: number } | null) ?? {};
    const modulus = Math.max(5, Math.floor(Number(task.modulus ?? 101)) || 101);
    const message = Math.floor(Number(task.message ?? 42)) || 0;
    const coprime = (key: number): number => {
        let candidate = Math.max(2, Math.floor(Math.abs(key)) || 2) % modulus;
        if (candidate === 0) candidate = 2;
        for (let tries = 0; tries < modulus; tries += 1) {
            if (modInverse(candidate, modulus) !== 0) return candidate;
            candidate = (candidate + 1) % modulus;
            if (candidate === 0) candidate = 1;
        }
        return 1;
    };
    const aliceKey = coprime(Number(task.aliceKey ?? 7));
    const bobKey = coprime(Number(task.bobKey ?? 13));
    const result = threePass(message, aliceKey, bobKey, modulus);
    const base = {
        modulus,
        message: result.message,
        aliceKey,
        bobKey,
        passes: result.passes,
        recovered: result.recovered,
        matched: result.matched,
    };

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(result, 0),
        edges: [],
        description: `Agree on prime modulus ${modulus} and private invertible keys a = ${aliceKey}, b = ${bobKey}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, revealed: 0 },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(result, 1),
        edges: [],
        description: `Alice sends A = m times a mod p = ${result.passes[0]}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, revealed: 1 },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(result, 2),
        edges: [],
        description: `Bob sends B = A times b mod p = ${result.passes[1]}; the value is locked twice.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...base, revealed: 2 },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(result, 3),
        edges: [],
        description: `Alice removes her layer, C = B times a-inverse mod p = ${result.passes[2]}, still locked by Bob.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, revealed: 3 },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(result, 4),
        edges: [],
        description: `Bob removes his layer, D = C times b-inverse mod p = ${result.passes[3]}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...base, revealed: 4 },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(result, 4),
        edges: [],
        description: `Check D equals the original message: ${result.recovered} equals ${result.message} is ${result.matched}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...base, revealed: 4, check: result.matched },
    };
    yield {
        stepNumber: step,
        entities: makeBars(result, 4),
        edges: [],
        description: `Done: recovered message ${result.recovered} after four passes. Toy multiplicative cipher, not secure.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...base, revealed: 4, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine mailing a secret inside a box that you lock with your own padlock. The receiver adds a second padlock and mails it back. You remove your lock, the receiver removes theirs, and the secret is delivered, even though the two of you never shared a key. The trick only works if the locks can be removed in any order, which is why the toy cipher multiplies by keys modulo a prime, an operation that commutes.",
        invariants: [
            "Each pass applies exactly one invertible key, either a lock or its inverse.",
            "After two passes the value carries both keys, and after four passes both are removed.",
            "The final value equals the message whenever both keys are coprime to the modulus.",
        ],
        correctness:
            "Let the padlocks be multiplication by a and b modulo the prime p. The transmitted values are m a, m a b, m b, and m, where each inverse exists because a and b are coprime to p. Because multiplication modulo p is commutative and associative, removing a from m a b leaves m b, and removing b leaves m. An independent brute-force inverse search in the tests confirms the recovered value for many choices of message and keys.",
        complexityRationale:
            "Each modular inverse costs O(log p) with the extended Euclidean algorithm and each pass is a single multiplication and reduction, so the protocol is constant work apart from the inverse. Only four transmitted values and a few scalars are stored, so space is constant.",
        uses: [
            "Teaching the idea of commutative encryption without key exchange",
            "Historical basis for no-key exchange protocols",
            "A model for multi-party layered encryption",
        ],
        references: [
            "Shamir, The Three-Pass Protocol (no-key protocol), 1980",
            "Menezes, van Oorschot, and Vanstone, Handbook of Applied Cryptography, Key Establishment Protocols",
        ],
        workedExample:
            "With p = 101, m = 42, a = 7, and b = 13, the passes are 92, 85, 41, and back to 42. Alice first multiplies by 7, Bob by 13, Alice by the inverse 29, and Bob by the inverse 70, so every lock is removed exactly once.",
    },
    id: "three-pass-protocol",
    name: "Three-Pass Protocol",
    category: "cryptography-security",
    complexity: { time: "O(log p)", space: "O(1)" },
    defaultInput: { modulus: 101, message: 42, aliceKey: 7, bobKey: 13 },
    visualType: "array",
    run,
    pseudocode: [
        "choose a prime modulus p and invertible private keys a and b",
        "Alice encrypts the message with a: A = m times a mod p",
        "Bob encrypts A with b: B = A times b mod p",
        "Alice removes a: C = B times a-inverse mod p",
        "Bob removes b: D = C times b-inverse mod p",
        "check that D equals the original message",
        "done: report the recovered message and the check",
    ],
};

export default module;
