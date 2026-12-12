/**
 * rsa-fault-attack.ts - RSA-CRT Fault Attack
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RSA signatures are often computed with the Chinese Remainder Theorem: take
 * the exponent modulo p-1 and q-1, sign in each prime field, and recombine.
 * If a hardware fault corrupts one branch, the faulty signature is still
 * valid modulo the other prime. Subtracting the message and taking a gcd with
 * the public modulus then exposes the prime that was corrupted, so one bad
 * signature can leak the entire private key.
 *
 * The numbers here are tiny and chosen for visibility; the arithmetic is the
 * same as in a real CRT implementation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log e) modular multiplications for each exponentiation
 *   Space: O(1) beyond the stored values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per named value: primes, modulus, exponents, signatures, and
 *     the gcd.
 *   - The value being computed is highlighted.
 *   - The faulty signature and the difference are red; a nontrivial gcd is
 *     green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Modular exponentiation by square-and-multiply. */
function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = ((base % modulus) + modulus) % modulus;
    let e = exponent;
    while (e > 0) {
        if (e & 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e = Math.floor(e / 2);
    }
    return result;
}

/** Greatest common divisor. */
function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const next = x % y;
        x = y;
        y = next;
    }
    return x;
}

/** Modular inverse by the extended Euclidean algorithm, or -1 if none exists. */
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
    return oldR === 1 ? ((oldS % modulus) + modulus) % modulus : -1;
}

interface Values {
    p: number;
    q: number;
    n: number;
    e: number;
    d: number;
    dp: number;
    dq: number;
    qInv: number;
    s: number;
    sFaulty: number;
    t: number;
    g: number;
    dRecovered: number;
}

const SLOTS: Array<keyof Values> = [
    "p",
    "q",
    "n",
    "e",
    "d",
    "dp",
    "dq",
    "qInv",
    "s",
    "sFaulty",
    "t",
    "g",
    "dRecovered",
];

/** Bars for every named value, with the active and faulty slots colored. */
function makeBars(values: Values, active: keyof Values, faulty: Set<keyof Values>): VisualEntity[] {
    return SLOTS.map((name, index) => {
        const value = values[name];
        let state: EntityState = "idle";
        if (name === active) state = "comparing";
        else if (faulty.has(name)) state = "error";
        else if (name === "g" && value > 1 && value < values.n) state = "sorted";
        return {
            id: `bar-${name}`,
            type: "bar" as const,
            label: name,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, name, value },
        };
    });
}

/** The RSA-CRT fault attack generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { p?: number; q?: number; e?: number; message?: number; fault?: number } | null) ??
        {};
    const p = Math.max(3, Math.floor(Number(task.p ?? 61)) || 61);
    const q = Math.max(3, Math.floor(Number(task.q ?? 53)) || 53);
    const e = Math.max(3, Math.floor(Number(task.e ?? 17)) || 17);
    const message = Math.max(1, Math.floor(Number(task.message ?? 65)) || 65);
    const fault = Math.max(0, Math.floor(Number(task.fault ?? 1)));

    const n = p * q;
    const phi = (p - 1) * (q - 1);
    const d = modInverse(e, phi);
    const dp = d % (p - 1);
    const dq = d % (q - 1);
    const qInv = modInverse(q % p, p);
    const sp = modPow(message % p, dp, p);
    const sq = modPow(message % q, dq, q);
    const combine = (branch: number): number =>
        sq + q * ((((qInv * (branch - sq)) % p) + p) % p);
    const s = combine(sp);
    const spFaulty = (sp + fault) % p;
    const sFaulty = combine(spFaulty);
    const t = (((modPow(sFaulty, e, n) - message) % n) + n) % n;
    const g = gcd(t, n);
    const factorRecovered = g > 1 && g < n;
    const dRecovered = factorRecovered ? modInverse(e, (g - 1) * (n / g - 1)) : -1;

    const values: Values = { p, q, n, e, d, dp, dq, qInv, s, sFaulty, t, g, dRecovered };
    const base = {
        p,
        q,
        n,
        e,
        message,
        fault,
        correctSignature: s,
        faultySignature: sFaulty,
        difference: t,
        gcdValue: g,
        factorRecovered,
        recoveredExponent: dRecovered,
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(values, "n", new Set()),
        edges: [],
        description: `RSA setup with primes p=${p} and q=${q}, public exponent e=${e}, and message m=${message}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, phase: "setup" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, "qInv", new Set()),
        edges: [],
        description: `CRT exponents d_p=${dp} and d_q=${dq}, plus q inverse ${qInv} modulo p.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, phase: "crt-parameters", dp, dq, qInv },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, "s", new Set()),
        edges: [],
        description: `Recombining the two branches gives the correct signature s=${s}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...base, phase: "sign" },
    };
    step += 1;

    const verified = modPow(s, e, n);
    yield {
        stepNumber: step,
        entities: makeBars(values, "s", new Set()),
        edges: [],
        description: `Verification: s^e mod n = ${verified}, which equals the message ${message}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, phase: "verify", verified },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, "sFaulty", new Set(["sFaulty"])),
        edges: [],
        description: `A fault adds ${fault} to the p-branch, changing s_p from ${sp} to ${spFaulty}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...base, phase: "fault", sp, spFaulty },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, "sFaulty", new Set(["sFaulty"])),
        edges: [],
        description: `The faulty recombination yields s'=${sFaulty}, still valid modulo q but wrong modulo p.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...base, phase: "faulty-signature" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, "t", new Set(["t"])),
        edges: [],
        description: `Difference t = (s'^e - m) mod n = ${t}; it is zero modulo the uncorrupted prime.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...base, phase: "difference", powered: modPow(sFaulty, e, n) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, "g", new Set()),
        edges: [],
        description: `gcd(t, n) = ${g}${factorRecovered ? ", a nontrivial factor of the modulus" : " (no factor recovered)"}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { ...base, phase: "gcd" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, "dRecovered", new Set()),
        edges: [],
        description: factorRecovered
            ? `Factoring n = ${g} * ${n / g} rebuilds the private exponent d'=${dRecovered}.`
            : "The gcd did not split n, so the private exponent cannot be rebuilt from this fault.",
        codeLineNumber: 8,
        layout: "array",
        meta: { ...base, phase: "rebuild", factor: factorRecovered ? g : -1 },
    };
    step += 1;

    const ciphertext = modPow(message, e, n);
    const recovered = factorRecovered ? modPow(ciphertext, dRecovered, n) : -1;
    yield {
        stepNumber: step,
        entities: makeBars(values, "dRecovered", new Set()),
        edges: [],
        description: factorRecovered
            ? `Decrypting the ciphertext with the rebuilt key returns ${recovered}, the original message.`
            : "Done: no key was recovered from this run.",
        codeLineNumber: 9,
        layout: "array",
        meta: { ...base, phase: "done", ciphertext, recoveredMessage: recovered },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A CRT signature is two independent signatures glued together. A fault in one half leaves the result correct in one prime field and wrong in the other, so the error is a multiple of exactly one secret prime. A greatest common divisor with the public modulus separates that prime out, and once the modulus is factored the private exponent follows.",
        invariants: [
            "The faulty signature still satisfies the RSA relation modulo the uncorrupted prime.",
            "The difference (s'^e - m) is divisible by the corrupted prime but not by the other one.",
            "A nontrivial gcd of that difference with n is always a proper factor of n.",
        ],
        correctness:
            "If the p-branch is corrupted, then s' is not congruent to s modulo p, so (s')^e - m is nonzero modulo p. The q-branch was untouched, so the same expression is zero modulo q. Hence p divides the difference while q does not, and the gcd with n = p*q is exactly p. Factoring n recovers phi and therefore d. If the fault happens to leave the difference zero, the gcd is n and this particular fault is uninformative, which is why attacks repeat until a useful fault occurs.",
        complexityRationale:
            "Each modular exponentiation uses O(log e) squarings and multiplications on numbers of O(log n) bits, and the gcd is logarithmic in n. Storage is a constant number of field elements.",
        uses: [
            "Attacking smart cards and hardware tokens with induced faults",
            "Motivating signature verification and redundancy checks before release",
            "Teaching why CRT implementations must protect both branches",
        ],
        references: [
            "Boneh, DeMillo, and Lipton, On the Importance of Checking Cryptographic Protocols for Faults, EUROCRYPT 1997",
            "Lenstra, Memo on RSA Signature Generation in the Presence of Faults, 1996",
        ],
        workedExample:
            "With p=61, q=53, e=17 and message 65, the correct signature verifies. A one-unit fault in the p-branch produces a faulty signature whose powered difference shares the factor 61 with the modulus, so gcd(difference, 3233) = 61 and the rest of the key is rebuilt from 61 and 53.",
    },
    id: "rsa-fault-attack",
    name: "RSA-CRT Fault Attack",
    category: "cryptography-security",
    complexity: { time: "O(log e) modular multiplications", space: "O(1)" },
    defaultInput: { p: 61, q: 53, e: 17, message: 65, fault: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "choose the RSA primes, public exponent, and message",
        "derive the CRT exponents and the inverse of q modulo p",
        "combine the two branch signatures with the CRT formula",
        "verify that the correct signature decrypts to the message",
        "inject a fault into one CRT branch",
        "recombine the faulty signature",
        "compute the difference between the faulty power and the message",
        "take the gcd of that difference with the modulus",
        "the gcd reveals a factor; rebuild the private exponent",
        "done: decrypt with the rebuilt key and recover the message",
    ],
};

export default module;
