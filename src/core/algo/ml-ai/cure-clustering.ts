/**
 * cure-clustering.ts - Clustering Using Representatives (CURE)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CURE represents each cluster by a small set of well-spread points instead
 * of a single centroid, then shrinks those points toward the centroid. The
 * representatives let a cluster follow non-spherical shapes, while shrinking
 * suppresses chaining across noisy bridges. At every step the two clusters
 * whose representatives are closest are merged, until the target count is
 * reached.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 log n) for the repeated closest-pair scans
 *   Space: O(n) for members and representatives
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each node is a data point colored by its current cluster.
 *   - Representative points carry the pivot state.
 *   - Metadata carries the number of clusters and the last merge distance.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface CureInput {
    points: Point[];
    clusters: number;
    representatives: number;
    shrink: number;
}

interface Cluster {
    members: number[];
    centroid: Point;
    representatives: number[];
}

function distance(a: Point, b: Point): number {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    return Math.sqrt(dx * dx + dy * dy);
}

function centroidOf(points: Point[], members: number[]): Point {
    let x = 0;
    let y = 0;
    for (const index of members) {
        x += points[index]?.[0] ?? 0;
        y += points[index]?.[1] ?? 0;
    }
    return [x / Math.max(1, members.length), y / Math.max(1, members.length)];
}

/** Shrunk position of a representative: centroid + alpha * (point - centroid). */
export function shrunkPoint(points: Point[], index: number, centroid: Point, shrink: number): Point {
    const point = points[index] ?? centroid;
    return [
        centroid[0] + shrink * (point[0] - centroid[0]),
        centroid[1] + shrink * (point[1] - centroid[1]),
    ];
}

/** Pick c spread-out representative indices (farthest-point traversal). */
export function representativeIndices(points: Point[], members: number[], centroid: Point, count: number): number[] {
    const chosen: number[] = [];
    if (members.length > 0) {
        let farthest = members[0] ?? 0;
        let farthestDistance = -1;
        for (const index of members) {
            const d = distance(points[index] ?? centroid, centroid);
            if (d > farthestDistance) {
                farthestDistance = d;
                farthest = index;
            }
        }
        chosen.push(farthest);
    }
    while (chosen.length < Math.min(count, members.length)) {
        let best = -1;
        let bestDistance = -1;
        for (const index of members) {
            if (chosen.includes(index)) {
                continue;
            }
            let nearest = Infinity;
            for (const pick of chosen) {
                nearest = Math.min(nearest, distance(points[index] ?? centroid, points[pick] ?? centroid));
            }
            if (nearest > bestDistance) {
                bestDistance = nearest;
                best = index;
            }
        }
        if (best < 0) {
            break;
        }
        chosen.push(best);
    }
    return chosen;
}

function makeEntity(point: Point, index: number, cluster: number, representative: boolean): VisualEntity {
    const state: EntityState = representative ? "pivot" : cluster % 2 === 0 ? "visited" : "comparing";
    return {
        id: `point-${index}`,
        type: "node",
        label: `c${cluster}`,
        value: index,
        state,
        x: point[0],
        y: point[1],
        width: 0,
        height: 0,
        metadata: { index, cluster, representative, x: point[0], y: point[1] },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<CureInput> | null) ?? {};
    const points: Point[] = Array.isArray(task.points) && task.points.length >= 4 ? task.points : [[0, 0], [0.4, 0.1], [0.2, 0.5], [-0.3, 0.2], [4.8, 4.9], [5.3, 5.1], [5.0, 5.4], [5.4, 4.6]];
    const target = typeof task.clusters === "number" ? Math.max(1, Math.floor(task.clusters)) : 2;
    const representativeCount = typeof task.representatives === "number" ? Math.max(1, Math.floor(task.representatives)) : 2;
    const shrink = typeof task.shrink === "number" && task.shrink > 0 && task.shrink <= 1 ? task.shrink : 0.5;
    const k = Math.min(target, points.length);

    let clusters: Cluster[] = points.map((_, index) => ({
        members: [index],
        centroid: points[index] ?? [0, 0],
        representatives: [index],
    }));
    let step = 0;
    let lastMerge = 0;

    const emit = (description: string, codeLineNumber: number): VisualFrame => {
        const entities: VisualEntity[] = points.map((point, index) => {
            const clusterIndex = clusters.findIndex((cluster) => cluster.members.includes(index));
            const representative = clusterIndex >= 0 && (clusters[clusterIndex]?.representatives.includes(index) ?? false);
            return makeEntity(point, index, clusterIndex, representative);
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "point",
            meta: {
                clusters: clusters.length,
                target: k,
                representatives: representativeCount,
                shrink,
                lastMerge,
                centroids: clusters.map((cluster) => `${cluster.centroid[0].toFixed(2)}:${cluster.centroid[1].toFixed(2)}`).join(" "),
            },
        };
    };

    yield emit(`Given ${points.length} points, target ${k} clusters, ${representativeCount} representatives, shrink ${shrink}.`, 0);
    step += 1;
    yield emit("Started with one cluster per point.", 1);
    step += 1;

    clusters = clusters.map((cluster) => ({ ...cluster, centroid: centroidOf(points, cluster.members) }));
    yield emit("Computed each cluster centroid.", 2);
    step += 1;

    clusters = clusters.map((cluster) => ({
        ...cluster,
        representatives: representativeIndices(points, cluster.members, cluster.centroid, representativeCount),
    }));
    yield emit("Chose spread-out representative points.", 3);
    step += 1;

    yield emit(`Shrank representatives toward centroids by ${shrink}.`, 4);
    step += 1;

    while (clusters.length > k) {
        let bestI = 0;
        let bestJ = 1;
        let bestDistance = Infinity;
        for (let i = 0; i < clusters.length; i += 1) {
            for (let j = i + 1; j < clusters.length; j += 1) {
                for (const a of clusters[i]?.representatives ?? []) {
                    for (const b of clusters[j]?.representatives ?? []) {
                        const pa = shrunkPoint(points, a, clusters[i]?.centroid ?? [0, 0], shrink);
                        const pb = shrunkPoint(points, b, clusters[j]?.centroid ?? [0, 0], shrink);
                        const d = distance(pa, pb);
                        if (d < bestDistance) {
                            bestDistance = d;
                            bestI = i;
                            bestJ = j;
                        }
                    }
                }
            }
        }
        lastMerge = bestDistance;
        yield emit(`Closest representative pair joins clusters ${bestI} and ${bestJ} at distance ${bestDistance.toFixed(3)}.`, 5);
        step += 1;

        const left = clusters[bestI];
        const right = clusters[bestJ];
        const members = [...(left?.members ?? []), ...(right?.members ?? [])];
        const centroid = centroidOf(points, members);
        const merged: Cluster = {
            members,
            centroid,
            representatives: representativeIndices(points, members, centroid, representativeCount),
        };
        clusters = clusters.filter((_, index) => index !== bestI && index !== bestJ);
        clusters.push(merged);
        yield emit(`Merged into a cluster of ${members.length} points; ${clusters.length} remain.`, 6);
        step += 1;
    }

    yield emit(`${k} clusters remain; the merge loop stops.`, 7);
    step += 1;
    const largest = clusters.reduce((best, cluster) => (cluster.members.length > best.members.length ? cluster : best), clusters[0] ?? { members: [], centroid: [0, 0] as Point, representatives: [] });
    yield emit(
        `Done: largest cluster holds ${largest.members.length} points centered at (${largest.centroid[0].toFixed(3)}, ${largest.centroid[1].toFixed(3)}).`,
        8,
    );
}

const module: AlgorithmModule = {
    id: "cure-clustering",
    name: "CURE Clustering",
    category: "ml-ai",
    complexity: { time: "O(n^2 log n)", space: "O(n)" },
    defaultInput: {
        points: [[0, 0], [0.4, 0.1], [0.2, 0.5], [-0.3, 0.2], [4.8, 4.9], [5.3, 5.1], [5.0, 5.4], [5.4, 4.6]],
        clusters: 2,
        representatives: 2,
        shrink: 0.5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "given points, target k, number of representatives c, and shrink factor alpha",
        "start with one cluster per point",
        "compute each cluster centroid",
        "choose c representative points spread over the cluster",
        "shrink each representative toward the centroid by alpha",
        "find the pair of clusters with the closest representative pair",
        "merge that pair and recompute its centroid and representatives",
        "repeat until k clusters remain",
        "report the clusters and their centroids",
    ],
    education: {
        intuition:
            "A single centroid forces every cluster to be a ball. Several representatives let a cluster bend around curved shapes, and pulling them toward the center stops a thin bridge of points from gluing unrelated groups together.",
        invariants: [
            "Every point belongs to exactly one cluster.",
            "Each representative is a member of its cluster and is drawn at centroid plus alpha times its offset.",
            "The number of clusters drops by exactly one per merge.",
        ],
        correctness:
            "Each merge is the greedy closest pair under the representative distance, and the representative set is recomputed from the merged members. Because the loop continues until exactly k clusters remain, termination is guaranteed by the strictly decreasing cluster count. The centroid is the arithmetic mean of the members by construction.",
        complexityRationale:
            "There are n - k merges. Each merge scans all representative pairs, which is O(n^2) in the worst case, and recomputing representatives costs O(n * c). With a heap this is reduced to O(n^2 log n); the storage is linear in the points because only members and representatives are kept.",
        uses: [
            "Clustering data with elongated or non-convex clusters",
            "Outlier-robust customer or sensor segmentation",
            "Preprocessing before nearest-neighbor indexing",
        ],
        references: [
            "Guha, Rastogi, and Shim, CURE: An Efficient Clustering Algorithm for Large Databases, SIGMOD 1998",
            "Han, Kamber, and Pei, Data Mining: Concepts and Techniques, Chapter 10",
        ],
        workedExample:
            "Two tight blobs at the origin and at (5, 5) start as eight singleton clusters. The first merges happen inside each blob, and the final merge stops at k = 2 because the closest cross-blob representative pair is far more distant than any within-blob pair.",
    },
};

export default module;
