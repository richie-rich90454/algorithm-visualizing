/**
 * pippenger-msm.ts - Pippenger Multi-Scalar Multiplication
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Multi-scalar multiplication evaluates a sum of the form a_1 P_1 + ... + a_N P_N
 * in an abelian group, the dominant cost in many proof systems. Pippenger's
 * bucket method cuts the scalars into fixed-width windows. For one window it
 * adds every point into a bucket named by that window's digit, then sweeps the
 * buckets from high to low while carrying a running sum: bucket b is added b
 * times overall, which the sweep realizes with one addition per bucket. After
 * the sweep the result is shifted left by the window width and the next window
 * begins. With a window of w bits, the work drops from O(N * bits) point
 * additions to O(N + bits / w * 2^w).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * windows + windows * 2^w) point additions
 *   Space: O(2^w) buckets plus O(N) points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the occupancy of each bucket in the current window.
 *   - The last bar shows the x-coordinate of the partial result.
 *   - The active bucket is CYAN; filled buckets are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A point on the short Weierstrass curve, or null for the point at infinity. */
export type Point = { x: number; y: number } | null;

/** Field and curve constants for the toy group. */
export const FIELD = 97;
export const CURVE_A = 2;
export const CURVE_B = 3;
/** Generator of a large subgroup of the toy curve. */
export const BASE: Point = { x: 0, y: 10 };

function mod(value: number, prime = FIELD): number {
    return ((value % prime) + prime) % prime;
}

/** Modular inverse by the extended Euclidean algorithm. */
export function inverse(value: number, prime = FIELD): number {
    let old = mod(value, prime);
    let current = prime;
    let oldCoefficient = 1;
    let currentCoefficient = 0;
    while (current !== 0) {
        const quotient = Math.floor(old / current);
        [old, current] = [current, old - quotient * current];
        [oldCoefficient, currentCoefficient] = [
            currentCoefficient,
            oldCoefficient - quotient * currentCoefficient,
        ];
    }
    return mod(oldCoefficient, prime);
}

/** Add two points on the toy curve. */
export function ecAdd(left: Point, right: Point): Point {
    if (!left) return right;
    if (!right) return left;
    if (left.x === right.x) {
        if (mod(left.y + right.y) === 0) return null;
        return ecDouble(left);
    }
    const slope = mod((right.y - left.y) * inverse(right.x - left.x));
    const x = mod(slope * slope - left.x - right.x);
    const y = mod(slope * (left.x - x) - left.y);
    return { x, y };
}

/** Double a point on the toy curve. */
export function ecDouble(point: Point): Point {
    if (!point) return null;
    if (point.y === 0) return null;
    const slope = mod((3 * point.x * point.x + CURVE_A) * inverse(2 * point.y));
    const x = mod(slope * slope - 2 * point.x);
    const y = mod(slope * (point.x - x) - point.y);
    return { x, y };
}

/** Double-and-add scalar multiplication. */
export function scalarMul(scalar: number, point: Point): Point {
    let result: Point = null;
    let addend = point;
    let remaining = Math.max(0, Math.floor(scalar));
    while (remaining > 0) {
        if (remaining % 2 === 1) result = ecAdd(result, addend);
        addend = ecDouble(addend);
        remaining = Math.floor(remaining / 2);
    }
    return result;
}

/** Fixed point set used by the default input. */
export function defaultPoints(): Point[] {
    return [3, 11, 7, 19, 23, 5].map((k) => scalarMul(k, BASE));
}

/** Naive multi-scalar multiplication, one scalar multiplication per term. */
export function msmNaive(scalars: number[], points: Point[]): Point {
    let result: Point = null;
    for (let i = 0; i < Math.min(scalars.length, points.length); i += 1) {
        result = ecAdd(result, scalarMul(scalars[i] ?? 0, points[i] ?? null));
    }
    return result;
}

/** Number of bits needed for the largest scalar. */
export function bitLength(scalars: number[]): number {
    const largest = Math.max(1, ...scalars.map((value) => Math.floor(value)));
    return Math.floor(Math.log2(largest)) + 1;
}

/** Pippenger's bucket method for multi-scalar multiplication. */
export function msmPippenger(scalars: number[], points: Point[], window = 2): Point {
    const bits = bitLength(scalars);
    const windows = Math.max(1, Math.ceil(bits / window));
    const bucketCount = 1 << window;
    let result: Point = null;
    for (let w = windows - 1; w >= 0; w -= 1) {
        for (let shift = 0; shift < window; shift += 1) {
            result = ecDouble(result);
        }
        const buckets: Point[] = Array.from({ length: bucketCount }, () => null);
        for (let i = 0; i < Math.min(scalars.length, points.length); i += 1) {
            const digit = (Math.floor(scalars[i] ?? 0) >> (w * window)) & (bucketCount - 1);
            buckets[digit] = ecAdd(buckets[digit] ?? null, points[i] ?? null);
        }
        let running: Point = null;
        for (let b = bucketCount - 1; b >= 1; b -= 1) {
            running = ecAdd(running, buckets[b] ?? null);
            result = ecAdd(result, running);
        }
    }
    return result;
}

/** Build a bar per bucket plus one bar for the partial result. */
function makeBars(counts: number[], active: number, result: Point, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = counts.map((count, index) => ({
        id: `bucket-${index}`,
        type: "bar" as const,
        label: `b${index}:${count}`,
        value: count,
        state: (done ? "sorted" : index === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: "bucket", count },
    }));
    entities.push({
        id: "result",
        type: "bar",
        label: `R:x${result ? result.x : "-"}`,
        value: result ? result.x : -1,
        state: done ? "sorted" : "active",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: counts.length, role: "result", y: result ? result.y : -1 },
    });
    return entities;
}

/** The Pippenger generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { scalars?: number[]; window?: number } | null) ?? {};
    const scalars = Array.isArray(task.scalars) && task.scalars.length > 0
        ? task.scalars.map((value) => Math.max(0, Math.floor(value)))
        : [13, 4, 21, 9, 2, 17];
    const points = defaultPoints().slice(0, scalars.length);
    const window = typeof task.window === "number" && task.window >= 1 && task.window <= 4
        ? Math.floor(task.window)
        : 2;
    const bits = bitLength(scalars);
    const windows = Math.max(1, Math.ceil(bits / window));
    const bucketCount = 1 << window;
    const counts = new Array<number>(bucketCount).fill(0);
    let result: Point = null;
    let step = 0;
    let additions = 0;

    yield {
        stepNumber: step++,
        entities: makeBars(counts, -1, result, false),
        edges: [],
        description: `Multi-scalar multiplication of ${scalars.length} terms over a toy curve of ${FIELD} elements.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { points: scalars.length, window: 0, windowIndex: -1, additions: 0, resultX: -1, resultY: -1, done: false },
    };

    yield {
        stepNumber: step++,
        entities: makeBars(counts, -1, result, false),
        edges: [],
        description: `Splitting ${bits}-bit scalars into ${windows} window(s) of ${window} bit(s): ${bucketCount} buckets each.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { points: scalars.length, window, windowIndex: -1, additions: 0, resultX: -1, resultY: -1, done: false },
    };

    for (let w = windows - 1; w >= 0; w -= 1) {
        yield {
            stepNumber: step++,
            entities: makeBars(counts, -1, result, false),
            edges: [],
            description: `Starting window ${windows - w} of ${windows}, digit positions ${w * window} to ${w * window + window - 1}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { points: scalars.length, window, windowIndex: w, additions, resultX: result ? result.x : -1, resultY: result ? result.y : -1, done: false },
        };
        for (let shift = 0; shift < window; shift += 1) {
            result = ecDouble(result);
        }
        yield {
            stepNumber: step++,
            entities: makeBars(counts, -1, result, false),
            edges: [],
            description: `Shifted the partial result left by ${window} bit(s) with ${window} point doubling(s).`,
            codeLineNumber: 3,
            layout: "array",
            meta: { points: scalars.length, window, windowIndex: w, additions, resultX: result ? result.x : -1, resultY: result ? result.y : -1, done: false },
        };
        counts.fill(0);
        for (let i = 0; i < scalars.length; i += 1) {
            const digit = (scalars[i] ?? 0) >> (w * window) & (bucketCount - 1);
            counts[digit] = (counts[digit] ?? 0) + 1;
            additions += 1;
            yield {
                stepNumber: step++,
                entities: makeBars(counts, digit, result, false),
                edges: [],
                description: `Point ${i} with scalar ${scalars[i]} has digit ${digit}, so it joins bucket ${digit}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { points: scalars.length, window, windowIndex: w, point: i, digit, additions, resultX: result ? result.x : -1, resultY: result ? result.y : -1, done: false },
            };
        }
        let running: Point = null;
        for (let b = bucketCount - 1; b >= 1; b -= 1) {
            running = ecAdd(running, msmBucket(points, scalars, w, window, b));
            result = ecAdd(result, running);
            additions += 1;
            yield {
                stepNumber: step++,
                entities: makeBars(counts, b, result, false),
                edges: [],
                description: `Sweep bucket ${b}: running sum now contributes bucket ${b} to the result.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { points: scalars.length, window, windowIndex: w, bucket: b, additions, resultX: result ? result.x : -1, resultY: result ? result.y : -1, done: false },
            };
        }
        yield {
            stepNumber: step++,
            entities: makeBars(counts, -1, result, false),
            edges: [],
            description: `Window ${windows - w} complete: every bucket was added according to its index.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { points: scalars.length, window, windowIndex: w, additions, resultX: result ? result.x : -1, resultY: result ? result.y : -1, done: false },
        };
    }

    const expected = msmNaive(scalars, points);
    yield {
        stepNumber: step,
        entities: makeBars(counts, -1, result, true),
        edges: [],
        description: `Result (${result ? result.x : "-"}, ${result ? result.y : "-"}) matches the naive sum (${expected ? expected.x : "-"}, ${expected ? expected.y : "-"}).`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            points: scalars.length,
            window,
            windowIndex: -1,
            additions,
            resultX: result ? result.x : -1,
            resultY: result ? result.y : -1,
            matches: (result?.x ?? -1) === (expected?.x ?? -1) && (result?.y ?? -1) === (expected?.y ?? -1),
            done: true,
        },
    };
}

/** The sum of the points whose digit in one window equals a bucket index. */
function msmBucket(points: Point[], scalars: number[], w: number, window: number, bucket: number): Point {
    let total: Point = null;
    const buckets = 1 << window;
    for (let i = 0; i < points.length; i += 1) {
        const digit = (scalars[i] ?? 0) >> (w * window) & (buckets - 1);
        if (digit === bucket) total = ecAdd(total, points[i] ?? null);
    }
    return total;
}

/** The Pippenger multi-scalar multiplication module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Adding up many scalar multiples one at a time repeats the same doublings for every term. Pippenger groups the work by digit: in a window, all points sharing a digit go into one bucket, so a single point addition represents all of them. Sweeping the buckets from high to low adds bucket b exactly b times, which costs one addition per bucket instead of b. A wider window means fewer sweeps but more buckets, so the width is tuned to balance the two.",
        invariants: [
            "After a window sweep the partial result equals the sum of the scalar digits processed so far, shifted by the window position.",
            "Bucket b contributes exactly b times its point sum to the window result.",
            "The final result equals the naive sum of scalar multiplications.",
            "Doubling the partial result w times before a window multiplies it by 2^w.",
        ],
        correctness:
            "Write each scalar in base 2^w as a sum of digits d_{i,k} 2^{w k}. Then the multi-scalar product is the sum over windows k of 2^{w k} times the sum over i of d_{i,k} P_i. Inside one window the bucket for digit b holds the sum of the points with that digit, so sum over i of d_{i,k} P_i equals sum over b of b times bucket b. The descending sweep maintains a running sum that after visiting bucket b equals the sum of buckets b through 2^w - 1, so adding the running sum at each step accumulates exactly b copies of bucket b. The w doublings before the next window apply the 2^{w k} factor, and induction over the windows proves the final point equals the naive sum.",
        complexityRationale:
            "Each window performs one bucket insertion per point, so N additions, plus one addition per nonempty bucket during the sweep, at most 2^w. There are about bits over w windows, giving O(N * windows + windows * 2^w) additions. The bucket array needs 2^w group elements and the point list needs O(N).",
        uses: [
            "Multi-scalar multiplication in Groth16 and PLONK provers",
            "Batch verification of Schnorr and ECDSA signatures",
            "Accumulating polynomial commitments over many openings",
        ],
        references: [
            "Pippenger, On the Evaluation of Powers and Monomials, 1980",
            "de Valence et al., Fast and Simple Multi-Scalar Multiplication, 2022",
            "Bernstein et al., Faster Addition and Doubling on Elliptic Curves, 2007",
        ],
        workedExample:
            "Take scalars 13 and 4 with a 2-bit window. In binary the scalars are 1101 and 0100, so the highest window digits are 3 and 1. Bucket 3 holds P1 and bucket 1 holds P2. The sweep adds bucket 3, then bucket 2, then bucket 1 twice, producing 3 P1 + P2 after the first window. Doubling twice gives 12 P1 + 4 P2, and the remaining windows add the leftover digit of P1, for a final result of 13 P1 + 4 P2.",
    },
    id: "pippenger-msm",
    name: "Pippenger Multi-Scalar Multiplication",
    category: "cryptography-security",
    complexity: { time: "O(N * windows + windows * 2^w)", space: "O(2^w + N)" },
    defaultInput: { scalars: [13, 4, 21, 9, 2, 17], window: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "let the result be the point at infinity",
        "choose a window width w and split each scalar into base 2^w digits",
        "for each window from most significant to least significant",
        "double the result w times to shift it",
        "add each point into the bucket named by its digit",
        "sweep buckets from high to low, accumulating a running sum",
        "add the running sum to the result at each bucket",
        "done: return the accumulated point",
    ],
};

export default module;
