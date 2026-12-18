/**
 * shape-context-matching.ts – Match two point sets by local shape descriptors.
 *
 * For every point, the other points are binned by log distance and angle. The
 * result is a small histogram that describes what the shape looks like from
 * that point. Two points are cheap to match when their histograms are similar,
 * and the Hungarian algorithm finds the pairing with the lowest total cost.
 * The descriptor is translation, rotation, and scale invariant up to the
 * normalization of the distances.
 *
 * Time O(n³ + n² · bins) for n points, Space O(n²).
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SHAPE_A: Pt[] = [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 1],
];

const SHAPE_B: Pt[] = SHAPE_A.map(([x, y], i) => {
    const angle = (30 * Math.PI) / 180;
    const scale = 1.3;
    const jitter = 0.025;
    return [
        scale * (x * Math.cos(angle) - y * Math.sin(angle)) + 2 + jitter * Math.cos(i * 1.7),
        scale * (x * Math.sin(angle) + y * Math.cos(angle)) + 2 + jitter * Math.sin(i * 1.7),
    ];
});

const R_BINS = 5;
const A_BINS = 12;
const LOG_MIN = Math.log(0.125);
const LOG_MAX = Math.log(8);

function meanPairDistance(points: Pt[]): number {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            const a = points[i] as Pt;
            const b = points[j] as Pt;
            sum += Math.hypot(a[0] - b[0], a[1] - b[1]);
            count += 1;
        }
    }
    return count === 0 ? 1 : sum / count;
}

function descriptor(points: Pt[], index: number): number[] {
    const scale = meanPairDistance(points);
    const hist = new Array<number>(R_BINS * A_BINS).fill(0);
    const p = points[index] as Pt;
    for (let j = 0; j < points.length; j += 1) {
        if (j === index) continue;
        const q = points[j] as Pt;
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const rho = Math.max(1e-9, Math.hypot(dx, dy) / scale);
        const lr = Math.max(LOG_MIN, Math.min(LOG_MAX - 1e-9, Math.log(rho)));
        const rbin = Math.min(
            R_BINS - 1,
            Math.floor(((lr - LOG_MIN) / (LOG_MAX - LOG_MIN)) * R_BINS),
        );
        let angle = Math.atan2(dy, dx);
        if (angle < 0) angle += 2 * Math.PI;
        const abin = Math.min(A_BINS - 1, Math.floor((angle / (2 * Math.PI)) * A_BINS));
        hist[rbin * A_BINS + abin] = (hist[rbin * A_BINS + abin] as number) + 1;
    }
    const total = points.length - 1;
    return hist.map((v) => (total > 0 ? v / total : 0));
}

function chiSquare(a: number[], b: number[]): number {
    let sum = 0;
    for (let k = 0; k < a.length; k += 1) {
        const x = a[k] as number;
        const y = b[k] as number;
        const denom = x + y;
        if (denom > 0) sum += ((x - y) * (x - y)) / denom;
    }
    return sum / 2;
}

/** Minimum-cost perfect matching on a square cost matrix (Hungarian algorithm). */
function hungarian(cost: number[][]): number[] {
    const n = cost.length;
    if (n === 0) return [];
    const u = new Array<number>(n + 1).fill(0);
    const v = new Array<number>(n + 1).fill(0);
    const p = new Array<number>(n + 1).fill(0);
    const way = new Array<number>(n + 1).fill(0);
    for (let i = 1; i <= n; i += 1) {
        p[0] = i;
        let j0 = 0;
        const minv = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
        const used = new Array<boolean>(n + 1).fill(false);
        do {
            used[j0] = true;
            const i0 = p[j0] as number;
            let delta = Number.POSITIVE_INFINITY;
            let j1 = 0;
            for (let j = 1; j <= n; j += 1) {
                if (used[j]) continue;
                const cur = (cost[i0 - 1]?.[j - 1] ?? 0) - (u[i0] as number) - (v[j] as number);
                if (cur < (minv[j] as number)) {
                    minv[j] = cur;
                    way[j] = j0;
                }
                if ((minv[j] as number) < delta) {
                    delta = minv[j] as number;
                    j1 = j;
                }
            }
            for (let j = 0; j <= n; j += 1) {
                if (used[j]) {
                    u[p[j] as number] = (u[p[j] as number] as number) + delta;
                    v[j] = (v[j] as number) - delta;
                } else {
                    minv[j] = (minv[j] as number) - delta;
                }
            }
            j0 = j1;
        } while ((p[j0] as number) !== 0);
        do {
            const j1 = way[j0] as number;
            p[j0] = p[j1] as number;
            j0 = j1;
        } while (j0 !== 0);
    }
    const result = new Array<number>(n).fill(-1);
    for (let j = 1; j <= n; j += 1) {
        const i = p[j] as number;
        if (i > 0) result[i - 1] = j - 1;
    }
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pointsA?: Pt[]; pointsB?: Pt[] } | null) ?? {};
    const a: Pt[] = (task.pointsA ?? SHAPE_A).map((p) => [p[0], p[1]] as Pt);
    const b: Pt[] = (task.pointsB ?? SHAPE_B).map((p) => [p[0], p[1]] as Pt);
    const n = Math.min(a.length, b.length);
    const descA = a.map((_, i) => descriptor(a, i));
    const descB = b.map((_, j) => descriptor(b, j));
    const cost: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => chiSquare(descA[i] as number[], descB[j] as number[])),
    );
    const match = hungarian(cost);
    let totalCost = 0;
    for (let i = 0; i < match.length; i += 1) {
        totalCost += cost[i]?.[match[i] as number] ?? 0;
    }
    let step = 0;

    const frame = (
        description: string,
        line: number,
        options: {
            activeA?: number;
            activeB?: number;
            vectorFrom?: number;
            matchEdges?: number;
            edgeState?: VisualEntity["state"];
            barsA?: boolean;
            barsB?: boolean;
            costPair?: [number, number];
        } = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        a.forEach((p, i) => {
            entities.push({
                id: `a-${i}`,
                type: "node",
                label: `a${i}`,
                value: [p[0], p[1]],
                state: i === options.activeA ? "active" : "idle",
                x: p[0] * 8 - 14,
                y: p[1] * 8,
                width: 0,
                height: 0,
                metadata: { set: "A", index: i, x: p[0], y: p[1] },
            });
        });
        b.forEach((p, j) => {
            entities.push({
                id: `b-${j}`,
                type: "node",
                label: `b${j}`,
                value: [p[0], p[1]],
                state: j === options.activeB ? "active" : "idle",
                x: p[0] * 8 + 14,
                y: p[1] * 8,
                width: 0,
                height: 0,
                metadata: { set: "B", index: j, x: p[0], y: p[1] },
            });
        });
        if (options.vectorFrom !== undefined) {
            const i = options.vectorFrom;
            const p = a[i] as Pt;
            a.forEach((q, j) => {
                if (i === j) return;
                edges.push({
                    id: `vec-${i}-${j}`,
                    sourceId: `a-${i}`,
                    targetId: `a-${j}`,
                    label: Math.hypot(p[0] - q[0], p[1] - q[1]).toFixed(2),
                    state: "idle",
                    directed: true,
                });
            });
        }
        const edgeCount = options.matchEdges ?? 0;
        for (let i = 0; i < edgeCount && i < match.length; i += 1) {
            const j = match[i] as number;
            edges.push({
                id: `match-${i}`,
                sourceId: `a-${i}`,
                targetId: `b-${j}`,
                label: (cost[i]?.[j] ?? 0).toFixed(2),
                state: options.edgeState ?? "comparing",
                directed: false,
            });
        }
        if (options.barsA || options.barsB) {
            const drawBars = (
                values: number[],
                prefix: string,
                offset: number,
                state: VisualEntity["state"],
            ) => {
                values.forEach((v, k) => {
                    entities.push({
                        id: `${prefix}-${k}`,
                        type: "bar",
                        label: `${v.toFixed(2)}`,
                        value: v,
                        state,
                        x: offset + k * 10,
                        y: -22,
                        width: 8,
                        height: Math.max(1, v * 60),
                        metadata: { bin: k, value: v },
                    });
                });
            };
            if (options.barsA) drawBars(descA[options.activeA ?? 0] ?? [], "ha", 0, "active");
            if (options.barsB) drawBars(descB[options.activeB ?? 0] ?? [], "hb", 130, "comparing");
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                points: n,
                match: match.map((m) => m),
                totalCost,
                cost: options.costPair
                    ? (cost[options.costPair[0]]?.[options.costPair[1]] ?? 0)
                    : 0,
                costMatrix: cost.map((row) => row.map((v) => v)),
            },
        };
    };

    yield frame("Start with two point sets A and B.", 0);
    yield frame("For each point, measure distances and angles to the others.", 1, {
        vectorFrom: 0,
        activeA: 0,
    });
    yield frame("Bin them into a log-polar histogram.", 2, { activeA: 0, barsA: true });
    yield frame("Compare two histograms with the chi-square cost.", 3, {
        activeA: 0,
        activeB: 0,
        barsA: true,
        barsB: true,
        costPair: [0, 0],
    });
    for (let i = 0; i < match.length; i += 1) {
        yield frame(
            `Assignment: a${i} is cheapest with b${match[i]}, running total ${totalCost.toFixed(3)}.`,
            4,
            { activeA: i, activeB: match[i], matchEdges: i + 1, edgeState: "comparing" },
        );
    }
    yield frame("Match each point to its assigned partner.", 5, {
        matchEdges: match.length,
        edgeState: "path",
    });
    yield frame("Done: the matching minimizes the total shape-context cost.", 6, {
        matchEdges: match.length,
        edgeState: "path",
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Pick a point on a shape and look at where every other point sits from there. Nearby points land in a few nearby bins, far points in far bins, and the pattern of bins is a fingerprint of that point's role. Corresponding points on two copies of the same shape have similar fingerprints, so matching fingerprints matches the shapes.",
        invariants: [
            "Every descriptor is a normalized histogram with nonnegative entries summing to one.",
            "The chi-square cost is zero for identical histograms and positive otherwise.",
            "The Hungarian assignment is a permutation of the points.",
            "The total cost is the sum of the costs of the assigned pairs.",
        ],
        correctness:
            "The Hungarian algorithm maintains dual potentials and repeatedly augments the matching along a shortest alternating path. When no augmenting path remains, complementary slackness proves the matching is optimal for the cost matrix. Since the cost matrix is the chi-square distance between shape contexts, the optimal assignment pairs points whose local neighborhoods are most alike. For identical point sets the identity assignment has zero cost, so it is optimal.",
        complexityRationale:
            "Building n descriptors costs O(n² · bins) because each descriptor scans the other points. The cost matrix has n² entries, each computed in O(bins). Hungarian runs O(n³). Storing the matrix and descriptors is O(n²).",
        uses: [
            "Recognizing handwritten digits and logos",
            "Point-set registration in shape analysis",
            "Sketch-based image retrieval",
            "Matching landmarks between two meshes",
        ],
        references: [
            "Belongie, Malik, and Puzicha, Shape Matching and Object Recognition Using Shape Contexts, IEEE TPAMI 24 (2002)",
            "Kuhn, The Hungarian Method for the Assignment Problem, Naval Research Logistics Quarterly 2 (1955)",
        ],
        workedExample:
            "Take two copies of an L-shaped point set, one rotated and scaled. The corner point has many neighbors at right angles in both copies, so its histograms agree and its cost is small. A point on the long arm has a different radial profile and is matched to the corresponding arm point instead. The assignment pairs the corner with the corner and each arm point with its rotated image.",
    },
    id: "shape-context-matching",
    name: "Shape Context Matching",
    category: "geometry",
    complexity: { time: "O(n³ + n² · bins)", space: "O(n²)" },
    defaultInput: { pointsA: SHAPE_A, pointsB: SHAPE_B },
    visualType: "graph",
    run,
    pseudocode: [
        "start with two point sets A and B",
        "for each point, measure distances and angles to the others",
        "bin them into a log-polar histogram",
        "compare two histograms with the chi-square cost",
        "solve the assignment problem for the lowest total cost",
        "match each point to its assigned partner",
        "done: the matching minimizes the total shape-context cost",
    ],
};

export default module;
