/**
 * bisecting-k-means.ts - Divisive k-means by Repeated Two-Means Splits
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bisecting k-means builds a hierarchy from the top down. It starts with all
 * points in one cluster, repeatedly picks the largest cluster, and splits it
 * with two-means (Lloyd) until k clusters exist. Unlike plain k-means, which
 * moves all centers at once, each split only refines one region, which makes
 * the procedure stable and easy to inspect.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * n * iterations) for n points and k clusters
 *   Space: O(n + k) for the assignment and centers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points in the cluster being split are comparing, other points unvisited.
 *   - Centers are pivot nodes labeled c0, c1, ...
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface BisectInput {
    points?: Point[];
    k?: number;
    maxIterations?: number;
}

interface Cluster {
    members: number[];
    centroid: Point;
}

interface SplitStep {
    groups: [number[], number[]];
    before: [Point, Point];
    after: [Point, Point];
}

function squaredDistance(a: Point, b: Point): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

function mean(points: Point[], members: number[]): Point {
    if (members.length === 0) {
        return [0, 0];
    }
    let sx = 0;
    let sy = 0;
    for (const index of members) {
        sx += points[index]![0];
        sy += points[index]![1];
    }
    return [sx / members.length, sy / members.length];
}

/** Deterministic two-means on one cluster; returns seeds and every iteration. */
function splitTwoMeans(
    members: number[],
    points: Point[],
    maxIterations: number,
): { seeds: [number, number]; history: SplitStep[] } {
    const sorted = [...members].sort((a, b) => a - b);
    const seedA = sorted[0] ?? 0;
    let seedB = seedA;
    let farthest = -1;
    for (const member of sorted) {
        const distance = squaredDistance(points[member]!, points[seedA]!);
        if (distance > farthest) {
            farthest = distance;
            seedB = member;
        }
    }
    if (seedB === seedA && sorted.length > 1) {
        seedB = sorted[1]!;
    }

    let centerA: Point = [...points[seedA]!];
    let centerB: Point = [...points[seedB]!];
    const history: SplitStep[] = [];
    let previous: string | null = null;

    for (let iteration = 0; iteration < maxIterations; iteration += 1) {
        const before: [Point, Point] = [[...centerA], [...centerB]];
        const groups: [number[], number[]] = [[], []];
        for (const member of sorted) {
            const dA = squaredDistance(points[member]!, centerA);
            const dB = squaredDistance(points[member]!, centerB);
            groups[dA <= dB ? 0 : 1].push(member);
        }
        if (groups[0].length === 0 || groups[1].length === 0) {
            const full = groups[0].length === 0 ? 1 : 0;
            const empty = 1 - full;
            let far = -1;
            let best = -1;
            for (const member of groups[full]) {
                const distance = squaredDistance(points[member]!, full === 0 ? centerA : centerB);
                if (distance > best) {
                    best = distance;
                    far = member;
                }
            }
            if (far >= 0) {
                groups[full] = groups[full].filter((member) => member !== far);
                groups[empty].push(far);
            }
        }
        const after: [Point, Point] = [mean(points, groups[0]), mean(points, groups[1])];
        history.push({ groups: [[...groups[0]], [...groups[1]]], before, after });
        centerA = after[0];
        centerB = after[1];

        const signature = `${groups[0].join(",")}|${groups[1].join(",")}`;
        if (previous === signature) {
            break;
        }
        previous = signature;
    }

    return { seeds: [seedA, seedB], history };
}

function makeEntities(
    points: Point[],
    clusters: Cluster[],
    activeCluster: number | null,
    completed: Set<number>,
): VisualEntity[] {
    const entities: VisualEntity[] = points.map(([x, y], index) => {
        let state: EntityState = "unvisited";
        const owner = clusters.findIndex((cluster) => cluster.members.includes(index));
        if (owner >= 0) {
            state = activeCluster === owner ? "comparing" : "visited";
        }
        if (completed.has(index) && activeCluster !== owner) {
            state = "sorted";
        }
        return {
            id: `point-${index}`,
            type: "node",
            label: `${index}`,
            value: [x, y],
            state,
            x: 120 + x * 42,
            y: 120 + y * 42,
            width: 0,
            height: 0,
            metadata: { index, cluster: owner },
        };
    });
    clusters.forEach((cluster, index) => {
        entities.push({
            id: `centroid-${index}`,
            type: "node",
            label: `c${index}`,
            value: [cluster.centroid[0], cluster.centroid[1]],
            state: "pivot",
            x: 120 + cluster.centroid[0] * 42,
            y: 120 + cluster.centroid[1] * 42,
            width: 0,
            height: 0,
            metadata: { index, centroid: true },
        });
    });
    return entities;
}

/** The bisecting k-means generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BisectInput | null) ?? {};
    const points: Point[] = task.points ?? [
        [0, 0],
        [0.5, 0.2],
        [-0.3, 0.4],
        [5, 5],
        [5.4, 4.8],
        [4.6, 5.3],
        [0, 6],
        [0.4, 6.3],
        [-0.4, 5.8],
    ];
    const k = Math.max(
        1,
        Math.min(typeof task.k === "number" ? Math.floor(task.k) : 3, Math.max(1, points.length)),
    );
    const maxIterations = Math.min(
        1000,
        Math.max(1, typeof task.maxIterations === "number" ? Math.floor(task.maxIterations) : 10),
    );

    const clusters: Cluster[] = [
        {
            members: points.map((_point, index) => index),
            centroid: mean(
                points,
                points.map((_point, index) => index),
            ),
        },
    ];
    const completed = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(points, clusters, null, completed),
        edges: [],
        description: `Start with one cluster holding all ${points.length} points; target k = ${k}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { k, clusters: [clusters[0]!.members], iterations: 0 },
    };
    step += 1;

    while (clusters.length < k) {
        yield {
            stepNumber: step,
            entities: makeEntities(points, clusters, null, completed),
            edges: [],
            description: `${clusters.length} of ${k} clusters exist; choose one to split.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { k, clusters: clusters.map((cluster) => [...cluster.members]) },
        };
        step += 1;

        let chosen = 0;
        for (let index = 1; index < clusters.length; index += 1) {
            if (clusters[index]!.members.length > clusters[chosen]!.members.length) {
                chosen = index;
            }
        }
        if (clusters[chosen]!.members.length < 2) {
            break;
        }
        yield {
            stepNumber: step,
            entities: makeEntities(points, clusters, chosen, completed),
            edges: [],
            description: `Split cluster ${chosen} with ${clusters[chosen]!.members.length} points.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { k, clusters: clusters.map((cluster) => [...cluster.members]), chosen },
        };
        step += 1;

        const { seeds, history } = splitTwoMeans(clusters[chosen]!.members, points, maxIterations);
        yield {
            stepNumber: step,
            entities: makeEntities(points, clusters, chosen, completed),
            edges: [],
            description: `Seed the two centers at points ${seeds[0]} and ${seeds[1]}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { k, clusters: clusters.map((cluster) => [...cluster.members]), seeds },
        };
        step += 1;

        for (const entry of history) {
            const preview: Cluster[] = clusters.map((cluster, index) =>
                index === chosen
                    ? { members: entry.groups[0], centroid: entry.before[0] }
                    : cluster,
            );
            preview.push({ members: entry.groups[1], centroid: entry.before[1] });
            yield {
                stepNumber: step,
                entities: makeEntities(points, preview, chosen, completed),
                edges: [],
                description: `Assign points to the nearer center: ${entry.groups[0].length} and ${entry.groups[1].length}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { k, clusters: preview.map((cluster) => [...cluster.members]) },
            };
            step += 1;

            const moved: Cluster[] = clusters.map((cluster, index) =>
                index === chosen ? { members: entry.groups[0], centroid: entry.after[0] } : cluster,
            );
            moved.push({ members: entry.groups[1], centroid: entry.after[1] });
            yield {
                stepNumber: step,
                entities: makeEntities(points, moved, chosen, completed),
                edges: [],
                description: `Move centers to (${entry.after[0].map((v) => v.toFixed(2)).join(", ")}) and (${entry.after[1].map((v) => v.toFixed(2)).join(", ")}).`,
                codeLineNumber: 5,
                layout: "point",
                meta: { k, clusters: moved.map((cluster) => [...cluster.members]) },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeEntities(points, clusters, chosen, completed),
            edges: [],
            description: `Two-means settled after ${history.length} iteration(s).`,
            codeLineNumber: 6,
            layout: "point",
            meta: {
                k,
                iterations: history.length,
                clusters: clusters.map((cluster) => [...cluster.members]),
            },
        };
        step += 1;

        const last = history[history.length - 1];
        if (last) {
            for (const member of clusters[chosen]!.members) {
                completed.delete(member);
            }
            clusters.splice(
                chosen,
                1,
                { members: last.groups[0], centroid: last.after[0] },
                { members: last.groups[1], centroid: last.after[1] },
            );
            for (const member of last.groups[0]) {
                completed.add(member);
            }
            for (const member of last.groups[1]) {
                completed.add(member);
            }
        }
        yield {
            stepNumber: step,
            entities: makeEntities(points, clusters, null, completed),
            edges: [],
            description: `Replace cluster ${chosen} with two clusters; now ${clusters.length} in total.`,
            codeLineNumber: 7,
            layout: "point",
            meta: { k, clusters: clusters.map((cluster) => [...cluster.members]) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(points, clusters, null, completed),
        edges: [],
        description: `Done: ${clusters.length} clusters ${clusters.map((cluster) => `[${cluster.members.join(", ")}]`).join(" ")}.`,
        codeLineNumber: 8,
        layout: "point",
        meta: { k, clusters: clusters.map((cluster) => [...cluster.members]) },
    };
}

/** The bisecting k-means module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of placing k centers at once, bisecting k-means keeps splitting the messiest region. Start with one blob, run ordinary two-means inside it, and keep both halves. Repeat on the largest blob until k exist. Each split is a small, local problem, so the result is less sensitive to the initial layout than a single global run.",
        invariants: [
            "Every point belongs to exactly one cluster at any time.",
            "A split replaces one cluster with two nonempty clusters whose union is the original.",
            "The number of clusters increases by exactly one per completed split.",
        ],
        correctness:
            "Two-means decreases the within-cluster sum of squares at every assignment or center move, so each split terminates at a fixed point or at the iteration cap. Because each split only partitions an existing cluster, the invariant that clusters partition the points is preserved. The procedure stops when k clusters exist or no cluster can be split, so it always terminates.",
        complexityRationale:
            "Each of the at most k minus one splits runs Lloyd on at most n points for a bounded number of iterations, and each iteration costs O(n) distance computations, giving O(k * n * iterations). The clusters and assignments together use O(n + k) space.",
        uses: [
            "Building a hierarchical topic or document tree",
            "Fast approximate clustering when k is moderate",
            "Producing nested clusters for downstream inspection",
        ],
        references: [
            "Steinbach, Karypis, and Kumar, A Comparison of Document Clustering Techniques, KDD Workshop on Text Mining, 2000",
            "MacQueen, Some Methods for Classification and Analysis of Multivariate Observations, 1967",
        ],
        workedExample:
            "Three tight groups near (0,0), (5,5), and (0,6) with k = 3: the first split separates (5,5) from the rest because it is far from everything else, and the second split separates the two remaining groups. Each two-means run converges in a few iterations because the groups are well separated.",
    },
    id: "bisecting-k-means",
    name: "Bisecting k-Means",
    category: "ml-ai",
    complexity: { time: "O(k * n * iterations)", space: "O(n + k)" },
    defaultInput: {
        points: [
            [0, 0],
            [0.5, 0.2],
            [-0.3, 0.4],
            [5, 5],
            [5.4, 4.8],
            [4.6, 5.3],
            [0, 6],
            [0.4, 6.3],
            [-0.4, 5.8],
        ],
        k: 3,
        maxIterations: 10,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with all points in one cluster",
        "while fewer than k clusters exist",
        "choose the largest cluster to split",
        "seed two centers at its first point and its farthest point",
        "assign each point to the nearer center",
        "move each center to the mean of its points",
        "repeat until the assignments stop changing",
        "replace the cluster with the two new clusters",
        "done: report the final clusters",
    ],
};

export default module;
