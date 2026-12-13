/**
 * invalid-curve-attack.ts - Invalid Curve Attack on Elliptic-Curve Diffie-Hellman
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When a Diffie-Hellman implementation accepts an arbitrary point without
 * checking that it lies on the agreed curve, an attacker can send points that
 * sit on a different curve sharing the same coefficient a. The group law only
 * uses a, so the victim's scalar multiplication runs happily on the rogue
 * curve, where the point has a small order. Repeating this for several
 * coprime orders leaks the private key modulo each order, and the Chinese
 * remainder theorem stitches the residues back into the full key.
 *
 * This module runs the attack on a small prime field where every step can be
 * brute-forced exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p^2) to scan rogue curves plus O(r) per recovered residue
 *   Space: O(p) for the curve points and the residue table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each frame is one row of labeled cells describing the current stage.
 *   - Modulus frames show the rogue point, the victim's multiple, and the
 *     recovered residue for that order.
 *   - The final frames show the CRT result and the public-key check.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

/** Modular inverse by the extended Euclidean algorithm. */
function inverse(value: number, prime: number): number {
    let a = ((value % prime) + prime) % prime;
    let b = prime;
    let x0 = 1;
    let x1 = 0;
    while (b !== 0) {
        const q = Math.floor(a / b);
        [a, b] = [b, a - q * b];
        [x0, x1] = [x1, x0 - q * x1];
    }
    return ((x0 % prime) + prime) % prime;
}

/**
 * Add two affine points of y^2 = x^3 + a x + b modulo a prime.
 * The point at infinity is represented by null. The formulas never use b,
 * which is exactly why a point from another curve is accepted.
 */
function addPoints(p: Point | null, q: Point | null, a: number, prime: number): Point | null {
    if (!p) return q;
    if (!q) return p;
    let slope: number;
    if (p.x === q.x) {
        if ((p.y + q.y) % prime === 0) return null;
        slope = ((3 * p.x * p.x + a) * inverse(2 * p.y, prime)) % prime;
    } else {
        slope = ((((q.y - p.y) % prime) + prime) % prime) * inverse(q.x - p.x, prime) % prime;
    }
    const x = ((slope * slope - p.x - q.x) % prime + prime) % prime;
    const y = ((slope * (p.x - x) - p.y) % prime + prime) % prime;
    return { x, y };
}

/** Scalar multiplication by double-and-add using only the a coefficient. */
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

/** Order of a point by repeated addition; the walk is bounded by the group size. */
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

/** First point with a nonzero y coordinate on y^2 = x^3 + a x + b. */
function findPoint(a: number, b: number, prime: number, squares: Map<number, number>): Point | null {
    for (let x = 0; x < prime; x += 1) {
        const rhs = ((x * x * x + a * x + b) % prime + prime) % prime;
        const y = squares.get(rhs);
        if (y !== undefined && y !== 0) return { x, y };
    }
    return null;
}

interface RogueModulus {
    order: number;
    point: Point;
    curveB: number;
}

/**
 * Walk rogue curves (same a, different b) and collect points of new prime
 * orders until their product exceeds the target.
 */
function collectModuli(
    a: number,
    realB: number,
    prime: number,
    target: number,
    maxPoints: number,
): RogueModulus[] {
    const squares = new Map<number, number>();
    for (let y = 0; y < prime; y += 1) {
        const key = (y * y) % prime;
        if (!squares.has(key)) squares.set(key, y);
    }
    const found: RogueModulus[] = [];
    const seen = new Set<number>();
    let product = 1;
    for (let b = 1; b < prime && product <= target && found.length < maxPoints; b += 1) {
        if (b === realB) continue;
        const discriminant = ((4 * a * a * a + 27 * b * b) % prime + prime) % prime;
        if (discriminant === 0) continue;
        const point = findPoint(a, b, prime, squares);
        if (!point) continue;
        const order = pointOrder(point, a, prime);
        if (order <= 1) continue;
        for (const q of primeFactors(order)) {
            if (q === 2 || seen.has(q)) continue;
            const sub = multiply(order / q, point, a, prime);
            if (!sub) continue;
            seen.add(q);
            found.push({ order: q, point: sub, curveB: b });
            product *= q;
            if (product > target) break;
        }
    }
    return found;
}

/** Chinese remainder theorem for pairwise coprime moduli. */
function crt(residues: number[], moduli: number[]): { value: number; modulus: number } {
    let value = 0;
    let modulus = 1;
    for (let i = 0; i < moduli.length; i += 1) {
        const m = moduli[i] ?? 1;
        const r = residues[i] ?? 0;
        const diff = ((r - value) % m + m) % m;
        const t = (diff * inverse(modulus % m, m)) % m;
        value = (value + modulus * t) % (modulus * m);
        modulus *= m;
    }
    return { value, modulus };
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

/** The invalid curve attack generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { prime?: number; a?: number; b?: number; privateKey?: number } | null) ?? {};
    const prime = typeof task.prime === "number" && task.prime > 4 ? Math.floor(task.prime) : 101;
    const a = typeof task.a === "number" ? task.a : 2;
    const realB = typeof task.b === "number" ? task.b : 3;
    const privateKey =
        typeof task.privateKey === "number" && task.privateKey > 1 ? Math.floor(task.privateKey) : 37;

    const squares = new Map<number, number>();
    for (let y = 0; y < prime; y += 1) {
        const key = (y * y) % prime;
        if (!squares.has(key)) squares.set(key, y);
    }
    const generator = findPoint(a, realB, prime, squares) ?? { x: 0, y: 0 };
    const publicKey = multiply(privateKey, generator, a, prime);
    const moduli = collectModuli(a, realB, prime, privateKey, 6);

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "p", value: prime },
            { label: "a", value: a },
            { label: "b", value: realB },
            { label: "G", value: formatPoint(generator) },
            { label: "Q=dG", value: formatPoint(publicKey) },
        ]),
        edges: [],
        description: `A victim uses the curve y^2 = x^3 + ${a}x + ${realB} over F_${prime} and publishes the point Q = ${formatPoint(publicKey)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            prime,
            a,
            b: realB,
            genX: generator.x,
            genY: generator.y,
            publicX: publicKey?.x ?? -1,
            publicY: publicKey?.y ?? -1,
        },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(
            moduli.map((m) => ({ label: `rogue b=${m.curveB}`, value: `order ${m.order}` })),
            -1,
        ),
        edges: [],
        description: `Rogue curves sharing a=${a} supply points of orders ${moduli.map((m) => m.order).join(", ")}; their product already exceeds the key.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { curves: moduli.length, orders: moduli.map((m) => m.order) },
    };

    const residues: number[] = [];
    const orders: number[] = [];
    let runningProduct = 1;
    for (let i = 0; i < moduli.length; i += 1) {
        const m = moduli[i] as RogueModulus;
        const victim = multiply(privateKey, m.point, a, prime);
        let residue = 0;
        if (victim) {
            for (let k = 1; k < m.order; k += 1) {
                if (samePoint(multiply(k, m.point, a, prime), victim)) {
                    residue = k;
                    break;
                }
            }
        }
        residues.push(residue);
        orders.push(m.order);
        runningProduct *= m.order;
        yield {
            stepNumber: step++,
            entities: makeCells(
                [
                    { label: "rogue P", value: formatPoint(m.point) },
                    { label: "victim R=dP", value: formatPoint(victim) },
                    { label: `order r=${m.order}`, value: m.order },
                    { label: "brute force", value: `d mod r = ${residue}` },
                    { label: "product", value: runningProduct },
                ],
                i + 1,
            ),
            edges: [],
            description: `On the rogue curve with b=${m.curveB}, the victim's R = dP has order ${m.order}; testing every multiple finds d = ${residue} mod ${m.order}.`,
            codeLineNumber: i === 0 ? 2 : 3,
            layout: "array",
            meta: {
                order: m.order,
                rogueX: m.point.x,
                rogueY: m.point.y,
                victimX: victim?.x ?? -1,
                victimY: victim?.y ?? -1,
                residue,
                product: runningProduct,
            },
        };
    }

    const combined = crt(residues, orders);
    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "residues", value: residues.join(", ") },
            { label: "moduli", value: orders.join(", ") },
            { label: "CRT value", value: combined.value },
            { label: "CRT modulus", value: combined.modulus },
            { label: "exact", value: privateKey < combined.modulus ? "yes" : "no" },
        ]),
        edges: [],
        description: `The Chinese remainder theorem combines the residues into d = ${combined.value} modulo ${combined.modulus}, which pins the key exactly.`,
        codeLineNumber: 4,
        layout: "array",
        meta: {
            recovered: combined.value,
            modulus: combined.modulus,
            exact: privateKey < combined.modulus,
        },
    };

    const recoveredPoint = multiply(combined.value, generator, a, prime);
    const matches = samePoint(recoveredPoint, publicKey);
    yield {
        stepNumber: step++,
        entities: makeCells([
            { label: "recovered dG", value: formatPoint(recoveredPoint) },
            { label: "published Q", value: formatPoint(publicKey) },
            { label: "match", value: matches ? "yes" : "no", state: matches ? "sorted" : "error" },
        ]),
        edges: [],
        description: `Multiplying the generator by the recovered key reproduces the published point ${formatPoint(publicKey)}, confirming the attack.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { recoveredX: recoveredPoint?.x ?? -1, recoveredY: recoveredPoint?.y ?? -1, matches },
    };

    yield {
        stepNumber: step,
        entities: makeCells([
            { label: "private key", value: combined.value, state: "sorted" },
            { label: "rogue points", value: moduli.length, state: "sorted" },
            { label: "verified", value: matches ? "yes" : "no", state: matches ? "sorted" : "error" },
        ]),
        edges: [],
        description: `Done: ${moduli.length} rogue points recovered the private key ${combined.value} with no access to the victim's machine.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { recovered: combined.value, curves: moduli.length, matches, done: true },
    };
}

/** The invalid curve attack module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A point on an elliptic curve is just a pair of numbers, and the addition law only looks at the coefficient a. If a peer never checks that an incoming point satisfies the agreed equation, the attacker can hand over a point from a sister curve with the same a but a different b. On that sister curve the point may have a tiny order, so the victim's secret multiple reveals the key modulo that order. Several coprime orders plus the Chinese remainder theorem rebuild the key.",
        invariants: [
            "Every rogue point satisfies y^2 = x^3 + a x + b' for the shared a and some other b'.",
            "The victim's scalar multiple stays inside the subgroup generated by the rogue point.",
            "The recovered residue equals the private key modulo the point's order.",
            "The combined modulus is the product of the pairwise coprime orders.",
        ],
        correctness:
            "Point addition and doubling on a short Weierstrass curve never reference b, only a, so the victim computes dP in the subgroup of order r generated by the rogue point P. Because that subgroup is cyclic of prime order, dP determines d modulo r uniquely, and brute force over the r possibilities recovers exactly that residue. The orders are distinct primes, so they are pairwise coprime and the Chinese remainder theorem gives the unique value modulo their product. When the product exceeds the key, the residue class contains only the true key.",
        complexityRationale:
            "Scanning rogue curves tests O(p) curves and walks O(p) points on each, so the search is O(p^2). Each residue costs O(r) point additions for a point of order r, and storing the curve points and residue table uses O(p) space.",
        uses: [
            "Auditing elliptic-curve libraries for missing point validation",
            "Explaining why compressed and uncompressed points must be validated after decoding",
            "Designing safe key-exchange APIs that derive points from a seed instead of accepting raw coordinates",
        ],
        references: [
            "Biehl, Meyer, and Muller, Differential Fault Attacks on Elliptic Curve Cryptosystems, 2000",
            "Antipa, Brown, Gallant, Lambert, Sapkota, and Wiener, Validation of Elliptic Curve Public Keys, 2003",
            "RFC 5480, Elliptic Curve Cryptography Subject Public Key Information",
        ],
        workedExample:
            "On the curve over F_101 with a=2 and b=3 the victim publishes Q = (10, 66). Rogue curves with the same a but a different b supply points of orders 23 and 17. The victim's multiples reveal d = 14 mod 23 and d = 3 mod 17, so the CRT gives d = 37 modulo 391, which is the true key, and 37G = (10, 66) equals Q.",
    },
    id: "invalid-curve-attack",
    name: "Invalid Curve Attack",
    category: "cryptography-security",
    complexity: { time: "O(p^2 + sum r)", space: "O(p)" },
    defaultInput: { prime: 101, a: 2, b: 3, privateKey: 37 },
    visualType: "array",
    run,
    pseudocode: [
        "fix the curve and the victim's published public key",
        "choose points on rogue curves that share the coefficient a but not b",
        "compute the victim's scalar multiple of each rogue point",
        "brute-force the small order to learn the private key modulo that order",
        "combine the residues with the Chinese remainder theorem",
        "done: verify the recovered key against the public key",
    ],
};

export default module;
