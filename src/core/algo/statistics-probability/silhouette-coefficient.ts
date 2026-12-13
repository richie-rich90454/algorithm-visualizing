/**
 * silhouette-coefficient.ts - Silhouette Clustering Validation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The silhouette scores each point by comparing how tightly it sits in its own
 * cluster with how close it is to the nearest other cluster. For a point, a is
 * the mean distance to the other members of its cluster and b is the smallest
 * mean distance to any other cluster; the score is (b - a) / max(a, b). Values
 * near one mean the point is well placed, values near zero mean it sits on a
 * boundary, and negative values suggest it belongs elsewhere.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for n points
 *   Space: O(n^2) for the distance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per point; its height is the point's silhouette.
 *   - The point being scored is highlighted while a and b are computed.
 *   - meta carries every per-point a, b, and s value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const distance = (p: number[], q: number[]): number => {
    let total = 0;
    for (let i = 0; i < Math.max(p.length, q.length); i += 1) {
        total += ((p[i] ?? 0) - (q[i] ?? 0)) ** 2;
    }
    return Math.sqrt(total);
};

function makeBars(
    sValues: number[],
    clusters: number[],
    current: number,
    done: boolean,
): VisualEntity[] {
    return sValues.map((value, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = value >= 0 ? "sorted" : "error";
        } else if (index === current) {
            state = "comparing";
        } else if (value !== 0) {
            state = "visited";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `p${index}:${value.toFixed(3)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, cluster: clusters[index] ?? 0 },
        };
    });
}

/** The silhouette generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number[][]; labels?: number[] } | null) ?? {};
    const points = (
        Array.isArray(task.points) && task.points.length > 0
            ? task.points
            : [
                  [0, 0],
                  [0, 1],
                  [1, 0],
                  [5, 5],
                  [5, 6],
                  [6, 5],
                  [10, 0],
                  [10, 1],
              ]
    ).map((point) => (Array.isArray(point) ? point.map((value) => Number(value)) : []));
    const labels = (
        Array.isArray(task.labels) && task.labels.length === points.length
            ? task.labels
            : [0, 0, 0, 1, 1, 1, 2, 2]
    ).map((value) => Math.floor(Number(value)));
    const n = points.length;

    const dist: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => distance(points[i] ?? [], points[j] ?? [])),
    );

    const sValues = Array<number>(n).fill(0);
    const aValues = Array<number>(n).fill(0);
    const bValues = Array<number>(n).fill(0);

    yield {
        stepNumber: 0,
        entities: makeBars(sValues, labels, -1, false),
        edges: [],
        description: `Scoring ${n} points in ${new Set(labels).size} clusters.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "init", n, clusters: new Set(labels).size },
    };
    let step = 1;

    for (let i = 0; i < n; i += 1) {
        const distances = dist[i] ?? [];
        yield {
            stepNumber: step,
            entities: makeBars(sValues, labels, i, false),
            edges: [],
            description: `Point ${i}: distances ${distances.map((value) => value.toFixed(2)).join(", ")}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { phase: "distances", point: i, distances },
        };
        step += 1;

        const own = Array.from({ length: n }, (_, j) => j).filter(
            (j) => j !== i && labels[j] === labels[i],
        );
        const a =
            own.length === 0
                ? 0
                : own.reduce((sum, j) => sum + (distances[j] ?? 0), 0) / own.length;
        aValues[i] = a;
        yield {
            stepNumber: step,
            entities: makeBars(sValues, labels, i, false),
            edges: [],
            description: `Point ${i}: mean distance to its own cluster a = ${a.toFixed(4)} over ${own.length} neighbor(s).`,
            codeLineNumber: 2,
            layout: "array",
            meta: { phase: "a", point: i, a, ownSize: own.length },
        };
        step += 1;

        const otherClusters = [...new Set(labels)].filter((cluster) => cluster !== labels[i]);
        let b = Number.POSITIVE_INFINITY;
        for (const cluster of otherClusters) {
            const members = Array.from({ length: n }, (_, j) => j).filter((j) => labels[j] === cluster);
            if (members.length === 0) {
                continue;
            }
            const mean = members.reduce((sum, j) => sum + (distances[j] ?? 0), 0) / members.length;
            b = Math.min(b, mean);
        }
        if (!Number.isFinite(b)) {
            b = 0;
        }
        bValues[i] = b;
        yield {
            stepNumber: step,
            entities: makeBars(sValues, labels, i, false),
            edges: [],
            description: `Point ${i}: nearest other cluster gives b = ${b.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { phase: "b", point: i, b },
        };
        step += 1;

        const denom = Math.max(a, b);
        sValues[i] = own.length === 0 || denom === 0 ? 0 : (b - a) / denom;
        yield {
            stepNumber: step,
            entities: makeBars(sValues, labels, i, false),
            edges: [],
            description: `Point ${i}: silhouette s = ${sValues[i]?.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { phase: "s", point: i, s: sValues[i] ?? 0 },
        };
        step += 1;
    }

    const overall = n === 0 ? 0 : sValues.reduce((sum, value) => sum + value, 0) / n;
    yield {
        stepNumber: step,
        entities: makeBars(sValues, labels, -1, true),
        edges: [],
        description: `Mean silhouette over ${n} points: ${overall.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { phase: "overall", overall },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(sValues, labels, -1, true),
        edges: [],
        description: `Done: overall silhouette ${overall.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            phase: "done",
            overall,
            sValues,
            aValues,
            bValues,
            labels,
            points,
            n,
        },
    };
}

/** The silhouette module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A good clustering puts each point close to its own group and far from the others. The silhouette turns that idea into a number between minus one and one by comparing the average distance inside the cluster with the average distance to the closest rival cluster. Averaging over points summarizes the whole partition.",
        invariants: [
            "a is a mean over the point's own cluster, excluding the point itself.",
            "b is the smallest mean distance over the other clusters.",
            "The score lies in [-(1), 1], with zero for a singleton cluster.",
        ],
        correctness:
            "If a point is much closer to its own cluster than to any other, then a is small relative to b and the score approaches one. If another cluster is closer, b is below a and the score is negative. The definition is symmetric in the distance metric and requires only that a and b use the same mean, so the average is a direct summary of how well the partition matches the geometry.",
        complexityRationale:
            "Building the distance matrix evaluates every ordered pair, which is O(n^2) distances, and each point then scans the matrix once, so time is O(n^2). The matrix is the dominant storage at O(n^2).",
        uses: [
            "Choosing the number of clusters in k-means or hierarchical clustering",
            "Auditing a labeling for points that may be misplaced",
            "Comparing different clustering algorithms on the same data",
        ],
        references: [
            "Rousseeuw, Silhouettes: A Graphical Aid to the Interpretation and Validation of Cluster Analysis, 1987",
            "Hastie, Tibshirani, and Friedman, The Elements of Statistical Learning, Section 14.3",
        ],
        workedExample:
            "Two tight clusters far apart give every point b much larger than a, so each score is near one and the average is near one. Moving one point into the wrong cluster makes its b smaller than its a, producing a negative score that pulls the average down.",
    },
    id: "silhouette-coefficient",
    name: "Silhouette Coefficient",
    category: "statistics-probability",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: {
        points: [
            [0, 0],
            [0, 1],
            [1, 0],
            [5, 5],
            [5, 6],
            [6, 5],
            [10, 0],
            [10, 1],
        ],
        labels: [0, 0, 0, 1, 1, 1, 2, 2],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the points and their cluster labels",
        "for each point compute the distance to every other point",
        "average the distances to points in its own cluster to get a",
        "average the distances to each other cluster and take the smallest as b",
        "set the silhouette to b minus a over the larger of a and b",
        "average the silhouettes over all points",
        "done: report the overall silhouette",
    ],
};

export default module;
