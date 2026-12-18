/**
 * denclue-clustering.ts - DENCLUE Density-Attractor Clustering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DENCLUE models the data as a kernel density estimate and treats each local
 * maximum, called a density attractor, as a cluster center. Every point climbs
 * the density surface by Gaussian mean shift until it stops moving, nearby
 * attractors are merged, and attractors whose density falls below a threshold
 * are discarded as noise. The result is a density-based clustering that, unlike
 * DBSCAN, assigns every point to an attractor and can express arbitrary shapes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2 * d) for n points in d dimensions
 *   Space: O(n * d) for the positions and densities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each point is a node that moves during hill climbing.
 *   - Attractor representatives are pivots; final clusters get distinct states
 *     and discarded attractors are errors.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface DenclueInput {
    points?: Point[];
    bandwidth?: number;
    maxIterations?: number;
    tolerance?: number;
    threshold?: number;
    mergeRadius?: number;
}

interface Group {
    representative: Point;
    members: number[];
    density: number;
}

function squaredDistance(a: Point, b: Point): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

function makeEntities(
    positions: Point[],
    densities: number[],
    clusters: number[],
    phase: "climb" | "merge" | "filter" | "final",
    representatives: number[],
): VisualEntity[] {
    const meanDensity =
        densities.length === 0
            ? 0
            : densities.reduce((sum, value) => sum + value, 0) / densities.length;
    return positions.map(([x, y], index) => {
        let state: EntityState = "idle";
        const cluster = clusters[index] ?? -2;
        if (phase === "climb") {
            state = (densities[index] ?? 0) >= meanDensity ? "active" : "comparing";
        } else if (phase === "merge") {
            state = representatives.includes(index) ? "pivot" : "visited";
        } else if (cluster < 0) {
            state = "error";
        } else if (cluster === 0) {
            state = "sorted";
        } else if (cluster === 1) {
            state = "visited";
        } else if (cluster === 2) {
            state = "path";
        } else {
            state = "highlight";
        }
        return {
            id: `point-${index}`,
            type: "node",
            label: `${index}`,
            value: [Number(x.toFixed(6)), Number(y.toFixed(6))],
            state,
            x: 120 + x * 40,
            y: 120 + y * 40,
            width: 0,
            height: 0,
            metadata: { index, density: Number((densities[index] ?? 0).toFixed(6)), cluster },
        };
    });
}

/** The DENCLUE generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DenclueInput | null) ?? {};
    const source: Point[] = task.points ?? [
        [0, 0],
        [0.4, 0.2],
        [-0.3, 0.3],
        [0.1, -0.4],
        [4, 4],
        [4.4, 4.2],
        [3.6, 4.1],
        [0, 8],
    ];
    const bandwidth = typeof task.bandwidth === "number" && task.bandwidth > 0 ? task.bandwidth : 1;
    const maxIterations = Math.min(
        1000,
        Math.max(1, typeof task.maxIterations === "number" ? Math.floor(task.maxIterations) : 15),
    );
    const tolerance = typeof task.tolerance === "number" ? task.tolerance : 1e-3;
    const threshold = typeof task.threshold === "number" ? task.threshold : 0.05;
    const mergeRadius = typeof task.mergeRadius === "number" ? task.mergeRadius : 0.05;

    const n = source.length;
    const normalizer = n === 0 ? 1 : 1 / (n * 2 * Math.PI * bandwidth * bandwidth);
    const density = (point: Point): number => {
        let total = 0;
        for (const other of source) {
            total += Math.exp(-squaredDistance(point, other) / (2 * bandwidth * bandwidth));
        }
        return total * normalizer;
    };
    const shift = (point: Point): Point => {
        let weight = 0;
        let sx = 0;
        let sy = 0;
        for (const other of source) {
            const w = Math.exp(-squaredDistance(point, other) / (2 * bandwidth * bandwidth));
            weight += w;
            sx += w * other[0];
            sy += w * other[1];
        }
        return weight === 0 ? [...point] : [sx / weight, sy / weight];
    };

    let positions: Point[] = source.map((point) => [...point]);
    const unknown = positions.map(() => -2);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(positions, positions.map(density), unknown, "climb", []),
        edges: [],
        description: `Place ${n} point(s) at their own coordinates with bandwidth ${bandwidth}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { positions: positions.flat(), bandwidth, threshold },
    };
    step += 1;

    let iteration = 0;
    for (; iteration < maxIterations; iteration += 1) {
        const densities = positions.map(density);
        yield {
            stepNumber: step,
            entities: makeEntities(positions, densities, unknown, "climb", []),
            edges: [],
            description: `Hill-climbing step ${iteration + 1} of ${maxIterations}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { positions: positions.flat(), iteration, densities },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeEntities(positions, densities, unknown, "climb", []),
            edges: [],
            description: `Densities range from ${Math.min(...densities).toFixed(4)} to ${Math.max(...densities).toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { positions: positions.flat(), densities },
        };
        step += 1;

        const targets = positions.map(shift);
        const gradients = positions.map((point, index) => {
            const target = targets[index]!;
            return [target[0] - point[0], target[1] - point[1]];
        });
        yield {
            stepNumber: step,
            entities: makeEntities(positions, densities, unknown, "climb", []),
            edges: [],
            description: `Gradient direction points toward the weighted mean of the neighborhood.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { positions: positions.flat(), gradients: gradients.flat() },
        };
        step += 1;

        positions = targets;
        const movement = Math.max(...gradients.map(([gx, gy]) => Math.hypot(gx, gy)), 0);
        yield {
            stepNumber: step,
            entities: makeEntities(positions, positions.map(density), unknown, "climb", []),
            edges: [],
            description: `Move every position uphill; largest move ${movement.toFixed(5)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { positions: positions.flat(), iteration, movement },
        };
        step += 1;

        if (movement < tolerance) {
            break;
        }
    }

    const attractors: Point[] = positions.map((point) => [...point]);
    const groups: Group[] = [];
    for (let index = 0; index < attractors.length; index += 1) {
        const attractor = attractors[index]!;
        let group = groups.find(
            (entry) =>
                Math.hypot(
                    entry.representative[0] - attractor[0],
                    entry.representative[1] - attractor[1],
                ) <= mergeRadius,
        );
        if (!group) {
            group = { representative: [...attractor], members: [], density: 0 };
            groups.push(group);
        }
        group.members.push(index);
    }
    for (const group of groups) {
        group.density = density(group.representative);
    }
    const representatives = groups.map((group) => group.members[0]!);
    yield {
        stepNumber: step,
        entities: makeEntities(
            attractors,
            attractors.map(density),
            unknown,
            "merge",
            representatives,
        ),
        edges: [],
        description: `Merged ${n} attractor position(s) into ${groups.length} group(s) within radius ${mergeRadius}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            positions: attractors.flat(),
            groups: groups.map((group) => group.members),
            groupDensities: groups.map((group) => Number(group.density.toFixed(6))),
        },
    };
    step += 1;

    const kept = groups.filter((group) => group.density >= threshold);
    const clusters = new Array<number>(n).fill(-1);
    for (const group of groups) {
        const rank = kept.indexOf(group);
        for (const member of group.members) {
            clusters[member] = rank;
        }
    }
    yield {
        stepNumber: step,
        entities: makeEntities(
            attractors,
            attractors.map(density),
            clusters,
            "filter",
            representatives,
        ),
        edges: [],
        description: `${kept.length} attractor(s) survive the density threshold ${threshold}; ${groups.length - kept.length} discarded as noise.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            positions: attractors.flat(),
            clusters,
            threshold,
            kept: kept.length,
        },
    };
    step += 1;

    const stepsRun = Math.min(iteration + 1, maxIterations);
    yield {
        stepNumber: step,
        entities: makeEntities(
            attractors,
            attractors.map(density),
            clusters,
            "final",
            representatives,
        ),
        edges: [],
        description: `Done: cluster assignment [${clusters.join(", ")}] after ${stepsRun} hill-climbing step(s).`,
        codeLineNumber: 7,
        layout: "point",
        meta: { positions: attractors.flat(), clusters, iterations: stepsRun },
    };
}

/** The DENCLUE module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Picture the data as a landscape of hills, where every point raises the ground around it. Clusters are the summits. DENCLUE lets each point walk uphill until it reaches a summit, groups points that end on the same summit, and throws away summits that are not tall enough to count. Because the walk follows the density surface, a cluster can bend into any shape.",
        invariants: [
            "Each position moves only to the weighted mean of the data, which never decreases its density.",
            "Points that reach attractors within the merge radius are assigned to the same group.",
            "A group below the density threshold is labeled noise, never a cluster.",
        ],
        correctness:
            "For a Gaussian kernel, the mean-shift update is exactly gradient ascent with a step of h squared divided by the density, so the density is nondecreasing along every move and is bounded above, which guarantees convergence to a stationary point. Merging is a transitive grouping within a fixed radius, and thresholding removes only groups whose representative density is too low, so the final assignment is a well-defined partition of the points into clusters plus noise.",
        complexityRationale:
            "Each hill-climbing iteration evaluates the kernel between every position and every data point, which is O(n^2) per iteration, and at most a fixed number of iterations run, so the time is O(iterations * n^2) in two dimensions. Storing positions, densities, and assignments is O(n).",
        uses: [
            "Clustering spatial or image data with irregular cluster shapes",
            "Finding modes of an estimated probability density",
            "Noise-robust segmentation before a downstream model",
        ],
        references: [
            "Hinneburg and Keim, A General Approach to Clustering in Large Databases with Noise, KDD 2003",
            "Comaniciu and Meer, Mean Shift: A Robust Approach Toward Feature Space Analysis, IEEE TPAMI 2002",
        ],
        workedExample:
            "Four points huddle near the origin and three near (4, 4), with one loner at (0, 8), bandwidth 1, and threshold 0.05. The huddles climb to two well-separated summits whose densities exceed the threshold, while the loner's summit is too shallow and is labeled noise.",
    },
    id: "denclue-clustering",
    name: "DENCLUE Clustering",
    category: "ml-ai",
    complexity: { time: "O(iterations * n^2 * d)", space: "O(n * d)" },
    defaultInput: {
        points: [
            [0, 0],
            [0.4, 0.2],
            [-0.3, 0.3],
            [0.1, -0.4],
            [4, 4],
            [4.4, 4.2],
            [3.6, 4.1],
            [0, 8],
        ],
        bandwidth: 1,
        maxIterations: 15,
        tolerance: 1e-3,
        threshold: 0.05,
        mergeRadius: 0.05,
    },
    visualType: "point",
    run,
    pseudocode: [
        "place every data point at its own position",
        "repeat for a fixed number of hill-climbing steps",
        "compute the kernel density at each position",
        "compute the density gradient",
        "move each position a small step uphill",
        "merge positions that converge to the same attractor",
        "discard attractors below the density threshold",
        "done: report the clusters",
    ],
};

export default module;
