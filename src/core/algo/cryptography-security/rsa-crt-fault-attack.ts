/**
 * rsa-crt-fault-attack.ts - The Bellcore Fault Attack on RSA-CRT
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A device speeds up RSA signing by computing the signature modulo each prime
 * factor separately with the Chinese Remainder Theorem. If a transient fault
 * corrupts one of those two half-signatures, the recombined result is still
 * correct modulo one prime but wrong modulo the other. Raising the faulty
 * signature to the public exponent and subtracting the message therefore gives
 * a number divisible by exactly one factor of the modulus, and one gcd reveals
 * that factor. This is a teaching model with small primes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log d) modular multiplications plus O(log n) for the gcd
 *   Space: O(1) for the integer state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show p, q, n, e, d, and the current signature candidate.
 *   - The quantity just computed is yellow; the final factors turn green.
 *   - The metadata carries the half-signatures and the gcd operand.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = base % modulus;
    let exp = exponent;
    while (exp > 0) {
        if (exp % 2 === 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        exp = Math.floor(exp / 2);
    }
    return result;
}

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

function modInverse(value: number, modulus: number): number {
    let oldR = ((value % modulus) + modulus) % modulus;
    let r = modulus;
    let oldS = 1;
    let s = 0;
    while (r !== 0) {
        const quotient = Math.floor(oldR / r);
        [oldR, r] = [r, oldR - quotient * r];
        [oldS, s] = [s, oldS - quotient * s];
    }
    return ((oldS % modulus) + modulus) % modulus;
}

function makeBars(
    values: number[],
    labels: string[],
    active: number,
    state: EntityState = "idle",
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `value-${labels[index]}`,
        type: "bar" as const,
        label: `${labels[index]}=${value}`,
        value,
        state: index === active ? "comparing" : state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, name: labels[index] ?? "" },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { message?: number; fault?: number } | null) ?? {};
    const p = 61;
    const q = 53;
    const n = p * q;
    const phi = (p - 1) * (q - 1);
    const e = 17;
    const d = modInverse(e, phi);
    const dp = d % (p - 1);
    const dq = d % (q - 1);
    const qInv = modInverse(q, p);
    const message = Math.max(2, Math.min(n - 2, Math.floor(task.message ?? 65)));
    const fault = Math.max(1, Math.floor(task.fault ?? 1));

    const labels = ["p", "q", "n", "e", "d", "s"];
    let s = 0;
    let step = 0;

    const frame = (
        values: number[],
        active: number,
        line: number,
        description: string,
        meta: Record<string, number | string | boolean>,
        state: EntityState = "idle",
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, labels, active, state),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(
        [p, q, n, e, d, s],
        2,
        0,
        `RSA modulus n = ${p} * ${q} = ${n} with public exponent e = ${e} and message m = ${message}.`,
        { phase: "setup", p, q, n, e, d, message },
    );

    yield frame(
        [p, q, n, e, d, s],
        4,
        1,
        `Private exponent d = ${d}, CRT exponents d_p = ${dp} and d_q = ${dq}, and q inverse ${qInv} mod p.`,
        { phase: "exponents", p, q, n, e, d, dp, dq, qInv },
    );

    const s1 = modPow(message, dp, p);
    const s2 = modPow(message, dq, q);
    yield frame(
        [p, q, n, e, d, s],
        0,
        2,
        `Half-signatures: s1 = m^d_p mod p = ${s1} and s2 = m^d_q mod q = ${s2}.`,
        { phase: "halves", p, q, n, e, d, s1, s2 },
    );

    const h = (((qInv * (s1 - s2)) % p) + p) % p;
    s = s2 + q * h;
    yield frame(
        [p, q, n, e, d, s],
        5,
        3,
        `Recombine: h = ${h}, so s = s2 + q*h = ${s2} + ${q}*${h} = ${s}.`,
        { phase: "recombine", p, q, n, e, d, s1, s2, h, s },
        "sorted",
    );

    const verified = modPow(s, e, n);
    yield frame(
        [p, q, n, e, d, s],
        3,
        4,
        `Check: s^e mod n = ${verified}, which equals the message ${message}, so the signature is valid.`,
        { phase: "verify", p, q, n, e, d, s, verified, valid: true },
        "sorted",
    );

    const s1Faulty = (s1 + fault) % p;
    yield frame(
        [p, q, n, e, d, s],
        0,
        5,
        `Fault injection: corrupt s1 from ${s1} to ${s1Faulty} (add ${fault} mod p).`,
        { phase: "fault", p, q, n, e, d, s1, s1Faulty, s2 },
        "error",
    );

    const hFaulty = (((qInv * (s1Faulty - s2)) % p) + p) % p;
    const faulty = s2 + q * hFaulty;
    const faultyVerified = modPow(faulty, e, n);
    yield frame(
        [p, q, n, e, d, faulty],
        5,
        6,
        `Faulty signature s' = ${faulty}; s'^e mod n = ${faultyVerified}, which no longer equals ${message}.`,
        { phase: "faulty", p, q, n, e, d, faulty, faultyVerified, valid: false },
        "error",
    );

    const difference = ((modPow(faulty, e, n) - message) % n + n) % n;
    const factor = gcd(difference, n);
    const other = factor === 0 ? 0 : n / factor;
    yield frame(
        [p, q, n, e, d, faulty],
        0,
        7,
        `gcd(s'^e - m mod n, n) = gcd(${difference}, ${n}) = ${factor}, a prime factor of n.`,
        { phase: "gcd", p, q, n, e, d, difference, factor },
        "comparing",
    );

    yield frame(
        [p, q, n, e, d, faulty],
        1,
        8,
        `Recovered factors ${factor} and ${other}; their product is ${factor * other} = n.`,
        { phase: "done", p, q, n, factor, other, recovered: factor * other },
        "sorted",
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Chinese Remainder Theorem lets a signer work modulo p and modulo q separately and then glue the two results together. Gluing is fragile: if one half is wrong, the glued signature is still right modulo the untouched prime but wrong modulo the other. Squaring and exponentiating that bad signature amplifies the disagreement into a multiple of exactly one prime, and a greatest common divisor with n exposes it.",
        invariants: [
            "The recombined signature is congruent to s1 modulo p and to s2 modulo q.",
            "Without a fault, s raised to e is congruent to the message modulo n.",
            "With a fault in one branch, the faulty signature raised to e is congruent to the message modulo exactly one prime.",
            "The gcd of that difference with n is a nontrivial factor unless the difference is zero.",
        ],
        correctness:
            "Write n = p*q. The recombination satisfies s' = s2 mod q, so s'^e = s2^e = m mod q because s2 was computed correctly modulo q. In the corrupted p branch s' is not congruent to s1, so with overwhelming likelihood s'^e is not congruent to m modulo p. Hence p divides s'^e - m only when the fault happened in the q branch, and q divides it in the case shown. A gcd of the difference with n therefore returns that prime, which the companion test checks against an independent CRT computation and a direct divisibility check.",
        complexityRationale:
            "Each modular exponentiation uses O(log exponent) modular multiplications by repeated squaring, and Euclid's gcd takes O(log n) steps on numbers of n's size. Everything fits in a constant number of machine integers for these teaching parameters.",
        uses: [
            "Attacking smart cards that sign with CRT and leak faults",
            "Motivating signature verification or blinding before release",
            "A concrete link between the CRT and integer factorization",
        ],
        references: [
            "Boneh, DeMillo, and Lipton, On the Importance of Checking Cryptographic Protocols for Faults, 1997",
            "Rivest, Shamir, and Adleman, A Method for Obtaining Digital Signatures and Public-Key Cryptosystems, 1978",
            "Kocher, Jaffe, and Jun, Introduction to Differential Power Analysis, 2011",
        ],
        workedExample:
            "With p = 61, q = 53, n = 3233, e = 17, and m = 65, the half-signatures are 39 and 5, the correct signature is 588, and 588^17 mod 3233 is 65. Corrupting the p branch by one gives s' = 2602 and s'^17 mod 3233 = 1496. Then s'^17 - m = 1431, and gcd(1431, 3233) = 53, so the attack recovers q = 53 and hence p = 61.",
    },
    id: "rsa-crt-fault-attack",
    name: "RSA-CRT Fault Attack (Bellcore)",
    category: "cryptography-security",
    complexity: { time: "O(log d + log n)", space: "O(1)" },
    defaultInput: { message: 65, fault: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "read the factors p and q, the public exponent e, and the message m",
        "compute the private exponent d and the crt exponents d_p and d_q",
        "compute the half-signatures s1 = m^d_p mod p and s2 = m^d_q mod q",
        "recombine s = s2 + q * (q^-1 * (s1 - s2) mod p)",
        "verify that s^e mod n equals the message",
        "inject a fault into one half-signature",
        "recombine the faulty signature and note that it fails to verify",
        "compute gcd(s'^e - m mod n, n) to recover a factor",
        "done: report the recovered factor and its partner",
    ],
};

export default module;
