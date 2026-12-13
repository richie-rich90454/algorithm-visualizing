/**
 * gap-statistic.ts - Tibshirani's Gap Statistic for Choosing k
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The gap statistic decides how many clusters a dataset has by comparing the
 * within-cluster dispersion at each k with the dispersion expected under a
 * null model that has no clusters. Reference datasets are drawn uniformly over
 * the bounding box of the data, clustered the same way, and their log
 * dispersions are averaged. The gap is that average minus the observed log
 * dispersion. The smallest k whose gap beats the next one, allowing for the
 * simulation error, is chosen.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K * B * n * k * iterations) for K candidates and B references
 *   Space: O(n) for the points, centers, and assignments
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Data points are nodes colored by their cluster assignment.
 *   - Reference log dispersions and the gap curve are drawn as bars.
 *   - meta carries inertia, reference logs, gap, standard error, and chosen k.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [0.5, 0.2],
    [-0.3, 0.4],
    [0.2, -0.4],
    [5, 5],
    [5.4, 4.7],
    [4.6, 5.2],
    [5.2, 5.5],
    [10, 0],
    [9.6, 0.4],
    [10.3, -0.3],
    [9.8, -0.5],
];

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function distance2(a: Point, b: Point): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

interface KMeansResult {
    assignments: number[];
    centers: Point[];
    inertia: number;
}

/** Deterministic k-means with farthest-first initialization. */
function kmeans(points: Point[], k: number): KMeansResult {
    const centers: Point[] = [points[0] ?? [0, 0]];
    while (centers.length < k) {
        let bestIndex = 0;
        let bestDistance = -1;
        points.forEach((point, index) => {
            let nearest = Infinity;
            for (const center of centers) {
                nearest = Math.min(nearest, distance2(point, center));
            }
            if (nearest > bestDistance + 1e-12) {
                bestDistance = nearest;
                bestIndex = index;
            }
        });
        centers.push(points[bestIndex] ?? [0, 0]);
    }

    let assignments = points.map(() => -1);
    for (let iteration = 0; iteration < 25; iteration += 1) {
        const next = points.map((point) => {
            let best = 0;
            let bestDistance = Infinity;
            centers.forEach((center, index) => {
                const distance = distance2(point, center);
                if (distance < bestDistance - 1e-12) {
                    bestDistance = distance;
                    best = index;
                }
            });
            return best;
        });
        const changed = next.some((value, index) => value !== assignments[index]);
        assignments = next;
        for (let cluster = 0; cluster < k; cluster += 1) {
            const members = points.filter((_point, index) => assignments[index] === cluster);
            if (members.length > 0) {
                centers[cluster] = [
                    members.reduce((sum, point) => sum + point[0], 0) / members.length,
                    members.reduce((sum, point) => sum + point[1], 0) / members.length,
                ];
            }
        }
        if (!changed) {
            break;
        }
    }
    const inertia = points.reduce(
        (sum, point, index) => sum + distance2(point, centers[assignments[index] ?? 0] ?? [0, 0]),
        0,
    );
    return { assignments, centers, inertia };
}

function makePointEntities(points: Point[], assignments: number[], done: boolean): VisualEntity[] {
    return points.map((point, index) => ({
        id: `point-${index}`,
        type: "node" as const,
        label: `c${(assignments[index] ?? 0) + 1}`,
        value: [point[0], point[1]],
        state: (done ? "sorted" : assignments[index] >= 0 ? "visited" : "idle") as EntityState,
        x: point[0],
        y: point[1],
        width: 0,
        height: 0,
        metadata: { index, cluster: assignments[index] ?? -1 },
    }));
}

function makeBars(
    labels: string[],
    values: number[],
    active: number,
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? `${index}`,
        value,
        state: (index === active ? "highlight" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

function sampleStandardDeviation(values: number[]): number {
    if (values.length < 2) {
        return 0;
    }
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance =
        values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
    return Math.sqrt(variance);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { points?: Point[]; maxK?: number; references?: number; seed?: number } | null) ?? {};
    const points =
        Array.isArray(task.points) && task.points.length > 1
            ? task.points.filter(
                  (point) => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]),
              )
            : DEFAULT_POINTS;
    const maxK = Math.max(2, Math.min(8, Math.floor(task.maxK ?? 5), points.length));
    const references = Math.max(2, Math.min(50, Math.floor(task.references ?? 8)));
    const seed = Number.isFinite(task.seed) ? Math.floor(task.seed as number) : 11;
    const rng = mulberry32(seed);
    const xs = points.map((point) => point[0]);
    const ys = points.map((point) => point[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const gaps: number[] = [];
    const standardErrors: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makePointEntities(points, points.map(() => -1), false),
        edges: [],
        description: `Gap statistic on ${points.length} points for k from 1 to ${maxK} with ${references} reference samples.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { maxK, references, seed, gaps: [], standardErrors: [] },
    };
    step += 1;

    for (let k = 1; k <= maxK; k += 1) {
        yield {
            stepNumber: step,
            entities: makePointEntities(points, points.map(() => -1), false),
            edges: [],
            description: `Evaluate k = ${k}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { k, maxK, references, gaps: gaps.slice(), standardErrors: standardErrors.slice() },
        };
        step += 1;

        const observed = kmeans(points, k);
        const logW = Math.log(Math.max(observed.inertia, 1e-12));
        yield {
            stepNumber: step,
            entities: makePointEntities(points, observed.assignments, false),
            edges: [],
            description: `Cluster the data into ${k} groups: within-cluster dispersion ${observed.inertia.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                k,
                inertia: observed.inertia,
                assignments: observed.assignments,
                logW,
                refLogs: [],
                gaps: gaps.slice(),
                standardErrors: standardErrors.slice(),
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makePointEntities(points, observed.assignments, false),
            edges: [],
            description: `Draw ${references} reference datasets uniformly over the bounding box [${minX}, ${maxX}] by [${minY}, ${maxY}].`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                k,
                inertia: observed.inertia,
                assignments: observed.assignments,
                logW,
                refLogs: [],
                gaps: gaps.slice(),
                standardErrors: standardErrors.slice(),
            },
        };
        step += 1;

        const refLogs: number[] = [];
        for (let reference = 0; reference < references; reference += 1) {
            const sample: Point[] = points.map(() => [
                minX + rng() * Math.max(1e-9, maxX - minX),
                minY + rng() * Math.max(1e-9, maxY - minY),
            ]);
            const clustered = kmeans(sample, k);
            refLogs.push(Math.log(Math.max(clustered.inertia, 1e-12)));
        }
        const meanRef = refLogs.reduce((sum, value) => sum + value, 0) / refLogs.length;
        const sd = sampleStandardDeviation(refLogs);
        const s = sd * Math.sqrt(1 + 1 / references);
        const gap = meanRef - logW;
        gaps.push(gap);
        standardErrors.push(s);

        yield {
            stepNumber: step,
            entities: makeBars(
                refLogs.map((_value, index) => `b${index + 1}`),
                refLogs,
                -1,
            ),
            edges: [],
            description: `Reference log dispersions for k = ${k}: ${refLogs.map((value) => value.toFixed(3)).join(", ")}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { k, logW, refLogs, meanRef, sd, s, gap, gaps: gaps.slice(), standardErrors: standardErrors.slice() },        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(
                gaps.map((_value, index) => `k=${index + 1}`),
                gaps,
                k - 1,
            ),
            edges: [],
            description: `Gap at k = ${k} is ${gap.toFixed(4)} = ${meanRef.toFixed(4)} - ${logW.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { k, gap, meanRef, logW, gaps: gaps.slice(), standardErrors: standardErrors.slice() },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(
                standardErrors.map((_value, index) => `s${index + 1}`),
                standardErrors,
                k - 1,
            ),
            edges: [],
            description: `Simulation error at k = ${k} is ${s.toFixed(4)} from the standard deviation ${sd.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { k, sd, s, gaps: gaps.slice(), standardErrors: standardErrors.slice() },
        };
        step += 1;
    }

    let chosen = maxK;
    for (let k = 1; k < maxK; k += 1) {
        if ((gaps[k - 1] ?? 0) >= (gaps[k] ?? 0) - (standardErrors[k] ?? 0)) {
            chosen = k;
            break;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            gaps.map((_value, index) => `k=${index + 1}`),
            gaps,
            chosen - 1,
        ),
        edges: [],
        description: `Choose k = ${chosen}: the smallest k whose gap beats the next gap minus its error.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { chosen, gaps: gaps.slice(), standardErrors: standardErrors.slice() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePointEntities(points, kmeans(points, chosen).assignments, true),
        edges: [],
        description: `Done: the gap statistic selects ${chosen} clusters; gap curve ${gaps.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 8,
        layout: "point",
        meta: { chosen, gaps: gaps.slice(), standardErrors: standardErrors.slice(), done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Adding clusters always lowers the within-cluster spread, so the raw dispersion can never tell you when to stop. The gap statistic asks a sharper question: how much better is this k than what the same k would achieve on data with no cluster structure at all? Reference data uniform over the data's bounding box provides that baseline. When the improvement stops growing, the extra cluster is fitting noise.",
        invariants: [
            "Reference datasets have the same number of points and the same bounding box as the data.",
            "The within-cluster dispersion is nonincreasing in k for both the data and each reference sample.",
            "The chosen k satisfies gap(k) >= gap(k+1) - s(k+1), or is the largest candidate.",
        ],
        correctness:
            "Under the null model of a single uniform component, the expected log dispersion of the reference data matches what unstructured data would produce. The gap is therefore an estimate of how much more concentrated the real data is than that null at the same k. The standard error accounts for the finite number of reference samples, and the one-standard-error rule picks the first k where the improvement is no longer distinguishable from noise.",
        complexityRationale:
            "For each of K values of k, the algorithm runs k-means on the data and on B reference samples, each costing O(n k iterations). The reference generation and the arrays of log dispersions add O(n) space per run.",
        uses: [
            "Choosing the number of clusters in market segmentation",
            "Selecting k for image color quantization",
            "Deciding the number of topics or cell types in omics data",
        ],
        references: [
            "Tibshirani, Walther, and Hastie, Estimating the Number of Clusters in a Data Set via the Gap Statistic, JRSS B, 2001",
            "Hartigan and Wong, Algorithm AS 136: A K-Means Clustering Algorithm, Applied Statistics, 1979",
        ],
        workedExample:
            "With three well-separated blobs, the dispersion drops sharply from k = 1 to k = 3 and barely at all afterward. The reference data keeps dropping at its usual smooth rate, so the gap peaks around k = 3 and the one-standard-error rule confirms it.",
    },
    id: "gap-statistic",
    name: "Gap Statistic",
    category: "statistics-probability",
    complexity: { time: "O(K * B * n * k * iterations)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS, maxK: 5, references: 8, seed: 11 },
    visualType: "point",
    run,
    pseudocode: [
        "read the data and set the cluster range and reference count",
        "for each candidate number of clusters k",
        "cluster the data into k groups and compute the within-cluster dispersion",
        "draw reference datasets uniformly over the data's bounding box",
        "cluster each reference dataset into k groups and record its dispersion",
        "compute the gap as the mean reference log dispersion minus the observed one",
        "compute the standard error of that mean",
        "choose the smallest k whose gap beats the next one minus its error",
        "done: report the chosen cluster count and the gap curve",
    ],
};

export default module;
