/**
 * aesa-metric-index.ts – AESA (Approximating and Eliminating Search Algorithm)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * AESA answers exact nearest-neighbor queries in a metric space. It stores
 * the full matrix of distances between the indexed points, so when a point p
 * is compared with the query q, the triangle inequality gives a lower bound
 * for every other point x:
 *
 *     d(q, x) ≥ |d(q, p) − d(p, x)|.
 *
 * The algorithm keeps the strongest such bound for each point, always probes
 * the point with the smallest bound, and discards any point whose bound
 * reaches the best distance found so far. Elimination is what saves work: a
 * single far-away probe can rule out many points at once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) preprocessing, O(n²) worst case per query, often far fewer
 *          distance evaluations
 *   Space: O(n²) for the distance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each candidate is a CELL showing its current lower bound.
 *   - The probed point is YELLOW (comparing).
 *   - The current nearest neighbor is GREEN (sorted).
 *   - Eliminated points are RED (error).
 *   - The query is a BLUE (active) cell.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Bounds are always admissible: lb[x] ≤ d(q, x).
 *   - Only an exact distance evaluation can raise a bound.
 *   - AESA needs no tree; the distance matrix is the index.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Outcome of one AESA nearest-neighbor query. */
export interface AesaResult {
    bestIndex: number;
    bestDistance: number;
    evaluated: number[];
    eliminated: number[];
    lowerBounds: number[];
    distanceMatrix: number[][];
}

/** Euclidean distance between two equal-length vectors. */
function distance(a: number[], b: number[]): number {
    let sum = 0;
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i += 1) {
        const delta = (a[i] ?? 0) - (b[i] ?? 0);
        sum += delta * delta;
    }
    return Math.sqrt(sum);
}

/**
 * Run AESA to find the point nearest to the query.
 *
 * @param points Indexed points.
 * @param query The query vector.
 * @returns The nearest index, its distance, and the elimination trail.
 */
export function aesaNearest(points: number[][], query: number[]): AesaResult {
    const n = points.length;
    const distanceMatrix = points.map((p) => points.map((q) => distance(p, q)));
    const lowerBounds = new Array<number>(n).fill(0);
    const evaluated = new Set<number>();
    let best = Infinity;
    let bestIndex = -1;

    for (;;) {
        let candidate = -1;
        let smallest = Infinity;
        for (let i = 0; i < n; i += 1) {
            if (!evaluated.has(i) && lowerBounds[i]! < smallest) {
                smallest = lowerBounds[i]!;
                candidate = i;
            }
        }
        if (candidate === -1 || smallest >= best) {
            break;
        }
        const dq = distance(query, points[candidate]!);
        evaluated.add(candidate);
        if (dq < best) {
            best = dq;
            bestIndex = candidate;
        }
        for (let j = 0; j < n; j += 1) {
            if (!evaluated.has(j)) {
                const bound = Math.abs(dq - (distanceMatrix[candidate]?.[j] ?? 0));
                lowerBounds[j] = Math.max(lowerBounds[j] ?? 0, bound);
            }
        }
    }

    const eliminated: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (!evaluated.has(i) && lowerBounds[i]! >= best) {
            eliminated.push(i);
        }
    }

    return {
        bestIndex,
        bestDistance: Number.isFinite(best) ? best : -1,
        evaluated: [...evaluated],
        eliminated,
        lowerBounds,
        distanceMatrix,
    };
}

const DEFAULT_POINTS: number[][] = [
    [0, 0],
    [10, 0],
    [4, 3],
    [12, 8],
    [1, 9],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { points?: number[][]; query?: number[] } | null) ?? {};
    const points =
        Array.isArray(task.points) && task.points.length > 0 ? task.points : DEFAULT_POINTS;
    const query = Array.isArray(task.query) ? task.query : [6, 2];

    const n = points.length;
    const D = points.map((p) => points.map((q) => distance(p, q)));
    const lb = new Array<number>(n).fill(0);
    const evaluated = new Set<number>();
    let best = Infinity;
    let bestIndex = -1;
    let step = 0;

    const cells = (pivot = -1): VisualEntity[] => {
        const list: VisualEntity[] = points.map((p, index) => {
            const eliminated = !evaluated.has(index) && lb[index]! >= best;
            const state: EntityState = evaluated.has(index)
                ? index === bestIndex
                    ? "sorted"
                    : "visited"
                : eliminated
                  ? "error"
                  : index === pivot
                    ? "comparing"
                    : "unvisited";
            return {
                id: `point-${index}`,
                type: "cell" as const,
                label: `p${index} lb=${lb[index]!.toFixed(2)}`,
                value: lb[index]!,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    index,
                    lb: lb[index]!,
                    evaluated: evaluated.has(index),
                    eliminated,
                },
            };
        });
        list.push({
            id: "query",
            type: "cell" as const,
            label: `q(${query.join(",")})`,
            value: 0,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: -1 },
        });
        return list;
    };

    const frame = (
        pivot: number,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(pivot),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            bestIndex,
            bestDistance: Number.isFinite(best) ? best : -1,
            evaluated: evaluated.size,
            lowerBounds: lb.map((value) => Number(value.toFixed(4))),
            distanceMatrix: D.map((row) => row.map((value) => Number(value.toFixed(4)))),
        },
    });

    // Line 0: setup.
    yield frame(
        -1,
        `Indexed ${n} points and a query; the O(n²) distance matrix is precomputed.`,
        0,
    );
    step += 1;

    // Line 1: initial bounds.
    yield frame(-1, `Initialize lb = 0 for every point and best = ∞.`, 1);
    step += 1;

    for (;;) {
        let candidate = -1;
        let smallest = Infinity;
        for (let i = 0; i < n; i += 1) {
            if (!evaluated.has(i) && lb[i]! < smallest) {
                smallest = lb[i]!;
                candidate = i;
            }
        }
        if (candidate === -1 || smallest >= best) {
            break;
        }

        // Line 2: choose the smallest bound.
        yield frame(
            candidate,
            `Probe p${candidate}: its lower bound ${smallest.toFixed(2)} is the smallest among open candidates.`,
            2,
        );
        step += 1;

        // Line 3: exact distance.
        const dq = distance(query, points[candidate]!);
        evaluated.add(candidate);
        const improved = dq < best;
        if (improved) {
            best = dq;
            bestIndex = candidate;
        }
        yield frame(
            candidate,
            `d(q, p${candidate}) = ${dq.toFixed(3)}${improved ? `, a new best` : `, not better than ${best.toFixed(3)}`}.`,
            3,
        );
        step += 1;

        // Line 4: tighten bounds.
        for (let j = 0; j < n; j += 1) {
            if (!evaluated.has(j)) {
                const bound = Math.abs(dq - (D[candidate]?.[j] ?? 0));
                lb[j] = Math.max(lb[j] ?? 0, bound);
            }
        }
        yield frame(
            candidate,
            `Triangle inequality raises bounds using |${dq.toFixed(3)} − D[p${candidate}][x]|.`,
            4,
        );
        step += 1;

        // Line 5: eliminate.
        const eliminatedNow = lb.filter((value, index) => !evaluated.has(index) && value >= best).length;
        yield frame(
            candidate,
            `${eliminatedNow} point(s) now have a bound at least the best distance ${best.toFixed(3)} and are eliminated.`,
            5,
        );
        step += 1;
    }

    // Line 6: result.
    yield frame(
        bestIndex,
        bestIndex >= 0
            ? `Done: nearest neighbor is p${bestIndex} at distance ${best.toFixed(3)} after ${evaluated.size} probes.`
            : `Done: no point could be probed; the index is empty.`,
        6,
    );
}

/** The AESA module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If you already know d(q, p) and d(p, x), the triangle inequality tells you that x cannot be closer to q than |d(q, p) − d(p, x)|. Storing all pairwise distances lets each probe tighten bounds for every other point, so most points are eliminated without ever measuring them.",
        invariants: [
            "Every lower bound satisfies lb[x] ≤ d(q, x).",
            "The best distance is the minimum over all evaluated points.",
            "An eliminated point has lb[x] ≥ best, so it cannot be the nearest neighbor.",
        ],
        correctness:
            "By the triangle inequality, |d(q, p) − d(p, x)| is a valid lower bound for d(q, x), and taking a maximum over probes preserves validity. The algorithm always probes a point with the smallest bound. When that bound reaches the best exact distance, every unprobed point is at least as far away, so the best point is optimal.",
        complexityRationale:
            "The distance matrix costs O(n²) space and preprocessing. A query evaluates at most n distances, each followed by an O(n) bound update, so the worst case is O(n²); strong elimination often makes it much smaller in practice.",
        uses: [
            "Exact similarity search in metric spaces",
            "Speaker and image retrieval with expensive distance functions",
            "The basis of pivot-based indexes such as LAESA",
        ],
        references: [
            "Vidal, An algorithm for finding nearest neighbors in (approximately) constant average time, Pattern Recognition Letters (1986)",
            "Chávez, Navarro, Baeza-Yates, and Marroquín, Searching in metric spaces, ACM Computing Surveys (2001)",
        ],
        workedExample:
            "With points p0=(0,0), p1=(10,0), p2=(4,3) and query q=(6,2), the first probe might be p0 at d=6.32. Then p1 has bound |6.32−10|=3.68 and p2 has bound |6.32−5|=1.32, so p2 is probed next at d=2.24. The remaining bound for p1 is max(3.68, |2.24−6.08|)=3.84, which is above 2.24, so p2 is the nearest neighbor.",
    },
    id: "aesa-metric-index",
    name: "AESA Metric Index",
    category: "data-structures",
    complexity: { time: "O(n²) query worst case", space: "O(n²)" },
    defaultInput: { points: DEFAULT_POINTS, query: [6, 2] },
    visualType: "grid",
    run,
    pseudocode: [
        "read points and query; precompute the pairwise distance matrix D",
        "set lower bound lb[j] ← 0 for every j and best ← ∞",
        "pick the unevaluated j with the smallest lb[j]",
        "compute d = distance(query, j); if d < best then best ← d, bestIndex ← j",
        "for every unevaluated i: lb[i] ← max(lb[i], |d − D[j][i]|)",
        "eliminate i whenever lb[i] ≥ best; repeat while a candidate remains",
        "done: bestIndex is the nearest neighbor with distance best",
    ],
};

export default module;
