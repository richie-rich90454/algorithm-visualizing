/**
 * local-outlier-factor.ts - Local Outlier Factor Anomaly Scoring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Local Outlier Factor compares the density around a point with the densities
 * around its k nearest neighbors. A point in a sparse region whose neighbors
 * sit in dense regions gets a score well above one and is flagged as an
 * outlier. Unlike a global threshold, the comparison is local, so clusters of
 * different density are treated fairly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 log n) to sort every point's neighbor distances
 *   Space: O(n * k) for neighbor lists plus O(n) density arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every point is a node at its coordinates.
 *   - The current point is the pivot, its neighbors are highlighted, and the
 *     finished frame colors every point green.
 *   - Meta carries the k-distances, local reachability densities, and LOF.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface LofInput {
    points?: Point[];
    k?: number;
}

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [0.5, 0.2],
    [0.2, 0.6],
    [0.9, 0.4],
    [0.4, 0.9],
    [0.7, 0.7],
    [1.1, 0.1],
    [6, 6],
];

function euclidean(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Indices of the k nearest neighbors, ties broken by index. */
function neighborsOf(points: Point[], index: number, k: number): number[] {
    return points
        .map((point, other) => ({ other, distance: euclidean(points[index]!, point) }))
        .filter((entry) => entry.other !== index)
        .sort((a, b) => (a.distance !== b.distance ? a.distance - b.distance : a.other - b.other))
        .slice(0, k)
        .map((entry) => entry.other);
}

function makeEntities(points: Point[], current: number, neighbors: number[], done: boolean): VisualEntity[] {
    return points.map(([x, y], index) => {
        let state: EntityState = "unvisited";
        if (done) {
            state = "sorted";
        } else if (index === current) {
            state = "pivot";
        } else if (neighbors.includes(index)) {
            state = "comparing";
        }
        return {
            id: `point-${index}`,
            type: "node" as const,
            label: `${index}`,
            value: [x, y],
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, x, y, neighbor: neighbors.includes(index) },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LofInput | null) ?? {};
    const raw = Array.isArray(task.points) ? task.points : DEFAULT_POINTS;
    const points: Point[] = raw.map((value) => [Number(value[0]) || 0, Number(value[1]) || 0]);
    const n = points.length;
    const k = Math.max(1, Math.min(Math.floor(Number(task.k ?? 2)) || 2, Math.max(1, n - 1)));

    const kDistance = new Array<number>(n).fill(0);
    const lrd = new Array<number>(n).fill(0);
    const lof = new Array<number>(n).fill(0);
    const neighbors: number[][] = Array.from({ length: n }, () => []);
    let step = 0;

    const emit = (line: number, description: string, current: number, done = false, extra: Record<string, unknown> = {}): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(points, current, current >= 0 ? neighbors[current] ?? [] : [], done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                k,
                n,
                kDistance: [...kDistance],
                lrd: [...lrd],
                lof: [...lof],
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Local Outlier Factor for ${n} points with k = ${k}.`, -1);

    if (n < 2) {
        yield emit(6, "Fewer than two points, so every score stays at zero.", -1, true);
        return;
    }

    for (let i = 0; i < n; i += 1) {
        neighbors[i] = neighborsOf(points, i, k);
        yield emit(1, `Point ${i} has neighbors ${neighbors[i]!.join(", ")}.`, i);
        const farthest = neighbors[i]![neighbors[i]!.length - 1];
        kDistance[i] = farthest === undefined ? 0 : euclidean(points[i]!, points[farthest]!);
        yield emit(2, `k-distance of point ${i} is ${kDistance[i]!.toFixed(4)}.`, i);
    }

    for (let i = 0; i < n; i += 1) {
        const reach = neighbors[i]!.map((other) => Math.max(kDistance[other]!, euclidean(points[i]!, points[other]!)));
        yield emit(3, `Reachability distances from point ${i}: ${reach.map((value) => value.toFixed(3)).join(", ")}.`, i, false, { reach });
        const meanReach = reach.length > 0 ? reach.reduce((total, value) => total + value, 0) / reach.length : 0;
        lrd[i] = meanReach > 0 ? 1 / meanReach : 0;
        yield emit(4, `Local reachability density of point ${i} is ${lrd[i]!.toFixed(4)}.`, i);
    }

    for (let i = 0; i < n; i += 1) {
        const neighborLrd = neighbors[i]!.map((other) => lrd[other]!);
        const meanLrd = neighborLrd.length > 0 ? neighborLrd.reduce((total, value) => total + value, 0) / neighborLrd.length : 0;
        lof[i] = lrd[i]! > 0 ? meanLrd / lrd[i]! : 0;
        yield emit(5, `LOF of point ${i} is ${lof[i]!.toFixed(4)}${lof[i]! > 1.5 ? " (outlier)" : ""}.`, i);
    }

    const worst = lof.reduce((best, value, index) => (value > (lof[best] ?? 0) ? index : best), 0);
    yield emit(6, `Done: point ${worst} has the highest LOF at ${lof[worst]!.toFixed(4)}.`, -1, true, { worst });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A global distance threshold misses outliers inside dense clusters and flags ordinary points inside sparse ones. LOF asks a local question instead: is this point's neighborhood sparser than the neighborhoods of its own neighbors? It compares the local density at a point with the average local density around its k nearest neighbors, so the answer is a ratio that is near one for ordinary points and above one for points in unusually thin regions.",
        invariants: [
            "Every point has exactly k nearest neighbors unless the set is smaller than k.",
            "The k-distance is the distance to the farthest of those neighbors.",
            "The reachability distance is never smaller than either the neighbor's k-distance or the direct distance.",
            "A LOF near one means the point's density matches its neighbors; a LOF above one means it is locally sparser.",
        ],
        correctness:
            "The local reachability density is the reciprocal of the mean reachability distance from a point to its neighbors, so it decreases as the neighborhood thins out. LOF divides the mean neighbor density by the point's own density. When a point sits in a sparse pocket surrounded by denser points, its own density is small while its neighbors' densities are larger, so the ratio exceeds one. The score is therefore a scale-free measure of local isolation rather than an absolute distance.",
        complexityRationale:
            "Finding the k nearest neighbors for one point sorts n - 1 distances, which costs O(n log n); doing this for all n points gives O(n^2 log n). The density passes scan the neighbor lists a constant number of times, and storing k neighbors per point plus three length-n arrays costs O(n * k) space.",
        uses: [
            "Fraud and network intrusion detection where anomalies cluster differently",
            "Sensor fault detection with unevenly dense operating regions",
            "Cleaning datasets before training a supervised model",
        ],
        references: [
            "Breunig, Kriegel, Ng, and Sander, LOF: Identifying Density-Based Local Outliers, SIGMOD 2000",
            "Chandola, Banerjee, and Kumar, Anomaly Detection: A Survey, ACM Computing Surveys 2009",
        ],
        workedExample:
            "Take a tight group of points near the origin and one point far away. With k equal to two, the far point's two neighbors are the closest group members, whose own neighborhoods are dense. The far point's local density is tiny, so the ratio of neighbor density to its own density is large and it is flagged. A point in the middle of the group has neighbors of similar density and scores close to one.",
    },
    id: "local-outlier-factor",
    name: "Local Outlier Factor",
    category: "ml-ai",
    complexity: { time: "O(n^2 log n)", space: "O(n * k)" },
    defaultInput: { points: DEFAULT_POINTS, k: 2 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize k and the point set",
        "for each point p find its k nearest neighbors",
        "k-distance(p) = distance to the k-th nearest neighbor",
        "reach-dist(p, o) = max(k-distance(o), distance(p, o))",
        "lrd(p) = 1 / mean reach-dist from p to its neighbors",
        "LOF(p) = mean lrd of neighbors / lrd(p)",
        "done: report every LOF score",
    ],
};

export default module;
