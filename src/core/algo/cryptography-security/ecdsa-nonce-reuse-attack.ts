/**
 * ecdsa-nonce-reuse-attack.ts - ECDSA Private Key Recovery from a Reused Nonce
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An ECDSA signature is the pair (r, s) with r the x-coordinate of the nonce
 * multiple kG and s = k^-1 (z + r d) mod n, where z is the message hash and d
 * the private key. If two different messages are signed with the same nonce k,
 * the two equations share k and d. Subtracting them cancels d and solves for
 * k, and substituting k back into either equation yields d. This module runs
 * the whole exchange on a small prime-order curve and recovers the key.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) scalar multiplications plus O(log n) modular inverses
 *   Space: O(1) beyond the curve arithmetic
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row of labeled cells per stage: curve, keys, r, both signatures,
 *     the recovered nonce, the recovered key, and the verification.
 *   - The active cell of the stage is yellow; a verified result is green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

/** Nonnegative remainder. */
function mod(value: number, modulus: number): number {
    return ((value % modulus) + modulus) % modulus;
}

/** Modular inverse by the extended Euclidean algorithm. */
function inverse(value: number, modulus: number): number {
    let a = mod(value, modulus);
    let b = modulus;
    let x0 = 1;
    let x1 = 0;
    while (b !== 0) {
        const q = Math.floor(a / b);
        [a, b] = [b, a - q * b];
        [x0, x1] = [x1, x0 - q * x1];
    }
    return mod(x0, modulus);
}

/** Add two affine points; null is the point at infinity. */
function addPoints(p: Point | null, q: Point | null, a: number, prime: number): Point | null {
    if (!p) return q;
    if (!q) return p;
    let slope: number;
    if (p.x === q.x) {
        if ((p.y + q.y) % prime === 0) return null;
        slope = (mod(3 * p.x * p.x + a, prime) * inverse(2 * p.y, prime)) % prime;
    } else {
        slope = (mod(q.y - p.y, prime) * inverse(q.x - p.x, prime)) % prime;
    }
    const x = mod(slope * slope - p.x - q.x, prime);
    const y = mod(slope * (p.x - x) - p.y, prime);
    return { x, y };
}

/** Double-and-add scalar multiplication. */
function multiply(k: number, point: Point | null, a: number, prime: number): Point | null {
    let result: Point | null = null;
    let addend = point;
    let scalar = Math.max(0, Math.floor(k));
    while (scalar > 0) {
        if (scalar & 1) result = addPoints(result, addend, a, prime);
        addend = addPoints(addend, addend, a, prime);
        scalar >>= 1;
    }
    return result;
}

/** Order of a point by repeated addition. */
function pointOrder(point: Point, a: number, prime: number): number {
    let current: Point | null = point;
    let order = 1;
    const limit = 2 * prime + 4;
    while (current && order <= limit) {
        current = addPoints(current, point, a, prime);
        order += 1;
    }
    return current ? -1 : order;
}

/** Distinct prime factors of a positive integer. */
function primeFactors(n: number): number[] {
    const factors: number[] = [];
    let value = n;
    for (let q = 2; q * q <= value; q += 1) {
        if (value % q === 0) {
            factors.push(q);
            while (value % q === 0) value /= q;
        }
    }
    if (value > 1) factors.push(value);
    return factors;
}

/**
 * Find a point of large prime order on y^2 = x^3 + a x + b.
 * The returned order n is prime and at least eleven so every inverse exists.
 */
function findGenerator(a: number, b: number, prime: number): { generator: Point; order: number } {
    const squares = new Map<number, number>();
    for (let y = 0; y < prime; y += 1) {
        const key = (y * y) % prime;
        if (!squares.has(key)) squares.set(key, y);
    }
    let best: { generator: Point; order: number } | null = null;
    for (let x = 0; x < prime; x += 1) {
        const rhs = mod(x * x * x + a * x + b, prime);
        const y = squares.get(rhs);
        if (y === undefined || y === 0) continue;
        const point: Point = { x, y };
        const order = pointOrder(point, a, prime);
        if (order <= 1) continue;
        const largest = Math.max(...primeFactors(order));
        if (!best || largest > best.order) {
            best = { generator: multiply(order / largest, point, a, prime) as Point, order: largest };
        }
    }
    return best ?? { generator: { x: 0, y: 1 }, order: 2 };
}

function samePoint(p: Point | null, q: Point | null): boolean {
    if (!p || !q) return p === q;
    return p.x === q.x && p.y === q.y;
}

function formatPoint(point: Point | null): string {
    return point ? `(${point.x},${point.y})` : "infinity";
}

interface CellSpec {
    label: string;
    value: number | string;
    state?: EntityState;
}

function makeCells(cells: CellSpec[], active = -1): VisualEntity[] {
    return cells.map((cell, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: cell.label,
        value: cell.value,
        state: cell.state ?? (index === active ? "comparing" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

/** The nonce reuse attack generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            prime?: number;
            a?: number;
            b?: number;
            privateKey?: number;
            nonce?: number;
            z1?: number;
            z2?: number;
        } | null) ?? {};
    let prime = typeof task.prime === "number" && task.prime > 4 ? Math.floor(task.prime) : 101;
    let a = typeof task.a === "number" ? task.a : 2;
    let b = typeof task.b === "number" ? task.b : 1;
    let found = findGenerator(a, b, prime);
    if (found.order < 5) {
        // A curve whose group has no odd factor cannot host a usable signature;
        // the published default curve always can.
        prime = 101;
        a = 2;
        b = 1;
        found = findGenerator(a, b, prime);
    }
    const { generator, order } = found;
    const n = order;

    let privateKey = mod(task.privateKey ?? 7, n - 2) + 2;
    let nonce = mod(task.nonce ?? 11, n - 1) + 1;
    let r = mod(multiply(nonce, generator, a, prime)?.x ?? 0, n);
    let guard = 0;
    while (r === 0 && guard < n) {
        nonce = (nonce % (n - 1)) + 1;
        r = mod(multiply(nonce, generator, a, prime)?.x ?? 0, n);
        guard += 1;
    }

    let z1 = mod(task.z1 ?? 3, n - 1) + 1;
    let z2 = mod(task.z2 ?? 5, n - 1) + 1;
    if (z1 === z2) z2 = (z2 % (n - 1)) + 1;
    const inverseNonce = inverse(nonce, n);
    let s1 = mod(inverseNonce * (z1 + r * privateKey), n);
    let s2 = mod(inverseNonce * (z2 + r * privateKey), n);
    guard = 0;
    while ((s1 === 0 || s2 === 0) && guard < n) {
        z1 = (z1 % (n - 1)) + 1;
        z2 = (z2 % (n - 1)) + 1;
        if (z1 === z2) z2 = (z2 % (n - 1)) + 1;
        s1 = mod(inverseNonce * (z1 + r * privateKey), n);
        s2 = mod(inverseNonce * (z2 + r * privateKey), n);
        guard += 1;
    }

    const publicKey = multiply(privateKey, generator, a, prime);
    const diffs = mod(z1 - z2, n);
    const sDiff = mod(s1 - s2, n);
    const recoveredNonce = mod(diffs * inverse(sDiff, n), n);
    const recoveredKey = mod((s1 * recoveredNonce - z1) * inverse(r, n), n);
    const checkPoint = multiply(recoveredKey, generator, a, prime);
    const matches = samePoint(checkPoint, publicKey);

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "p", value: prime },
            { label: "a", value: a },
            { label: "b", value: b },
            { label: "G", value: formatPoint(generator) },
            { label: "order n", value: n },
        ]),
        edges: [],
        description: `ECDSA over y^2 = x^3 + ${a}x + ${b} mod ${prime} with a generator of prime order n = ${n}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { prime, a, b, order: n, genX: generator.x, genY: generator.y },
    };

    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "private d", value: privateKey, state: "highlight" },
            { label: "nonce k", value: nonce, state: "highlight" },
            { label: "Q = dG", value: formatPoint(publicKey) },
        ]),
        edges: [],
        description: `The signer holds d = ${privateKey} and picks the nonce k = ${nonce}, publishing Q = ${formatPoint(publicKey)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { privateKey, nonce, publicX: publicKey?.x ?? -1, publicY: publicKey?.y ?? -1 },
    };

    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "kG", value: formatPoint(multiply(nonce, generator, a, prime)) },
            { label: "r = x(kG) mod n", value: r, state: "comparing" },
        ]),
        edges: [],
        description: `The nonce multiple kG has x-coordinate giving r = ${r}, the shared part of both signatures.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { r },
    };

    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "message z1", value: z1 },
            { label: "s1", value: s1, state: "comparing" },
            { label: "r", value: r },
        ]),
        edges: [],
        description: `Signing message z1 = ${z1} gives s1 = ${s1} = (z1 + r d) k^-1 mod n.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { r, z1, s1 },
    };

    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "message z2", value: z2 },
            { label: "s2", value: s2, state: "comparing" },
            { label: "r", value: r },
        ]),
        edges: [],
        description: `Signing message z2 = ${z2} with the same k gives s2 = ${s2}, so the nonce was reused.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { r, z2, s2 },
    };

    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "z1 - z2", value: diffs },
            { label: "s1 - s2", value: sDiff },
            { label: "k recovered", value: recoveredNonce, state: "sorted" },
        ]),
        edges: [],
        description: `Subtracting the signatures cancels d, and k = (z1 - z2)(s1 - s2)^-1 = ${recoveredNonce} mod n.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { recoveredNonce, diffZ: diffs, diffS: sDiff },
    };

    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "r^-1", value: inverse(r, n) },
            { label: "s1 k - z1", value: mod(s1 * recoveredNonce - z1, n) },
            { label: "d recovered", value: recoveredKey, state: "sorted" },
        ]),
        edges: [],
        description: `Substituting k into s1 = (z1 + r d) k^-1 gives d = ${recoveredKey} mod n.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { recoveredKey },
    };

    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "dG", value: formatPoint(checkPoint) },
            { label: "published Q", value: formatPoint(publicKey) },
            { label: "match", value: matches ? "yes" : "no", state: matches ? "sorted" : "error" },
        ]),
        edges: [],
        description: `The recovered key reproduces the published point ${formatPoint(publicKey)}, so the attack succeeded.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { checkX: checkPoint?.x ?? -1, checkY: checkPoint?.y ?? -1, matches },
    };

    yield {
        stepNumber: step,
        entities: makeCells([
            { label: "private key", value: recoveredKey, state: "sorted" },
            { label: "nonce", value: recoveredNonce, state: "sorted" },
            { label: "verified", value: matches ? "yes" : "no", state: matches ? "sorted" : "error" },
        ]),
        edges: [],
        description: `Done: reusing the nonce exposed d = ${recoveredKey}; a fresh random nonce per signature prevents this.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { recoveredKey, recoveredNonce, matches, done: true },
    };
}

/** The nonce reuse attack module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two signatures made with the same random nonce are two equations in the same two unknowns, the nonce and the private key. Subtracting the equations eliminates the key and leaves a single equation for the nonce. Once the nonce is known, either signature solves for the key. The nonce must therefore be unpredictable and never reused.",
        invariants: [
            "Both signatures share the same r because r depends only on the nonce.",
            "s = k^-1 (z + r d) mod n holds for each message hash z.",
            "The difference s1 - s2 equals k^-1 (z1 - z2) mod n, independent of d.",
            "A recovered key that reproduces the public key is necessarily the signer's key.",
        ],
        correctness:
            "From s1 - s2 = k^-1 (z1 - z2) mod n and the invertibility of both factors modulo the prime n, k = (z1 - z2)(s1 - s2)^-1 mod n. Substituting into s1 k = z1 + r d and multiplying by r^-1 gives d = (s1 k - z1) r^-1 mod n. Because the curve group has prime order, dG equals the published Q exactly when d is the signer's key.",
        complexityRationale:
            "Each scalar multiplication is O(log n) point operations, and every other step is a constant number of modular inverses and multiplications, so the total is O(log n) group operations with O(1) extra storage.",
        uses: [
            "Explaining why nonce generation must use a cryptographically secure random source",
            "Post-mortem analysis of real wallet and console signing failures",
            "Deterministic nonce schemes such as RFC 6979, which derive k from the key and message",
        ],
        references: [
            "FIPS 186-5, Digital Signature Standard",
            "RFC 6979, Deterministic Usage of DSA and ECDSA",
            "Kelsey, Schneier, and Hall, Side Channel Cryptanalysis of Product Ciphers, 1998",
        ],
        workedExample:
            "On the default curve the generator has prime order n = 23. With d = 9 and k = 12 the nonce multiple gives r = 21. Messages z1 = 4 and z2 = 6 produce s1 = 18 and s2 = 22, so s1 - s2 = 19 and z1 - z2 = 21. Then k = 21 times 19^-1 = 12 mod 23, and d = (18 times 12 - 4) times 21^-1 = 9 mod 23, which reproduces the published Q.",
    },
    id: "ecdsa-nonce-reuse-attack",
    name: "ECDSA Nonce Reuse Attack",
    category: "cryptography-security",
    complexity: { time: "O(log n)", space: "O(1)" },
    defaultInput: { b: 1, privateKey: 7, nonce: 11, z1: 3, z2: 5 },
    visualType: "array",
    run,
    pseudocode: [
        "fix a curve of prime order n with generator G",
        "choose the private key d and a nonce k",
        "compute r as the x-coordinate of kG reduced modulo n",
        "sign the first message: s1 = (z1 + r d) k^-1 mod n",
        "sign the second message with the same nonce: s2 = (z2 + r d) k^-1 mod n",
        "subtract to cancel d and recover k = (z1 - z2)(s1 - s2)^-1 mod n",
        "plug k back in to recover d = (s1 k - z1) r^-1 mod n",
        "verify that dG equals the published public key",
        "done: report the recovered private key",
    ],
};

export default module;
