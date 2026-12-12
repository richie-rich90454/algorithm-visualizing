/**
 * ivf-index.ts – Inverted File (IVF) Vector Index.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An IVF index partitions vectors into k lists around k centroids. Each vector
 * is stored in the list of its nearest centroid. A nearest-neighbor query ranks
 * the centroids by distance and scans only the nprobe closest lists, so it
 * touches a small fraction of the data. With nprobe equal to k the answer is
 * exact; with small nprobe it is a fast approximation with high recall.
 *
 * This is distinct from HNSW (a navigable graph), from an LSH table (random
 * buckets without centroids), and from product quantization (which compresses
 * codes rather than partitioning by centroid).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   build:  O(n k d) to assign n points to k centroids of dimension d
 *   query:  O(k d + m d) for m scanned points in the probed lists
 *   space:  O(n d) vectors plus O(n) list entries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds one CELL per centroid with its list size.
 *   - Each later row is a list, holding its point indices.
 *   - The probed lists are COMPARING; the best candidate is SORTED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every point belongs to exactly one list.
 *   - A point's list is the nearest centroid at build time.
 *   - Probing every list reproduces the brute-force nearest neighbor.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const dist2 = (a: number[], b: number[]): number => {
    let sum = 0;
    const width = Math.max(a.length, b.length);
    for (let i = 0; i < width; i += 1) {
        const delta = (a[i] ?? 0) - (b[i] ?? 0);
        sum += delta * delta;
    }
    return sum;
};

const nearest = (point: number[], centroids: number[][]): number => {
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < centroids.length; i += 1) {
        const distance = dist2(point, centroids[i]);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    return best;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            points?: number[][];
            centroids?: number[][];
            nprobe?: number;
            queries?: number[][];
        } | null) ?? {};
    const points = Array.isArray(task.points)
        ? task.points.slice(0, 40).map((point) => point.map(Number))
        : [
              [0, 0],
              [0.5, 0.2],
              [1, 0],
              [5, 5],
              [5.2, 4.8],
              [4.8, 5.1],
              [9, 1],
              [8.8, 1.2],
          ];
    const centroids = Array.isArray(task.centroids)
        ? task.centroids.slice(0, 8).map((point) => point.map(Number))
        : [
              [0.5, 0.1],
              [5, 5],
              [9, 1],
          ];
    const queries = Array.isArray(task.queries)
        ? task.queries.slice(0, 8).map((point) => point.map(Number))
        : [
              [0.2, 0.1],
              [5, 5],
              [8.9, 1.1],
              [3, 3],
          ];
    const nprobe = Math.max(1, Math.min(Math.trunc(task.nprobe ?? 2), centroids.length));

    const lists: number[][] = centroids.map(() => []);
    const assignment: number[] = points.map(() => -1);
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: Set<string>,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        centroids.forEach((_, index) => {
            const id = `c-${index}`;
            entities.push({
                id,
                type: "cell",
                label: `C${index} (${lists[index].length})`,
                value: lists[index].length,
                state: highlight.has(id) ? "comparing" : "visited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, kind: "centroid" },
            });
        });
        lists.forEach((members, listIndex) => {
            members.forEach((pointIndex, position) => {
                const id = `p-${listIndex}-${pointIndex}`;
                const state: EntityState = highlight.has(id) ? "comparing" : "unvisited";
                entities.push({
                    id,
                    type: "cell",
                    label: String(pointIndex),
                    value: pointIndex,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 1 + listIndex, col: position, list: listIndex },
                });
            });
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                counts: lists.map((list) => list.length).join(","),
                assignment: assignment.join(","),
                nprobe,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap("Empty IVF index: k centroids and k empty inverted lists.", 0, new Set(), {});

    for (let index = 0; index < points.length; index += 1) {
        const list = nearest(points[index], centroids);
        assignment[index] = list;
        lists[list].push(index);
        yield snap(
            `Point ${index} is nearest to centroid ${list}, so append it to list ${list}.`,
            1,
            new Set([`c-${list}`, `p-${list}-${index}`]),
            { point: index },
        );
    }

    for (const query of queries) {
        const ranked = centroids
            .map((centroid, index) => ({ index, distance: dist2(query, centroid) }))
            .sort((a, b) => a.distance - b.distance || a.index - b.index)
            .map((entry) => entry.index);
        const probe = ranked.slice(0, nprobe);
        yield snap(
            `Query [${query.join(", ")}]: rank centroids by distance, probe ${probe.map((i) => `C${i}`).join(", ")}.`,
            2,
            new Set(probe.map((index) => `c-${index}`)),
            { query: query.join(","), probe: probe.join(",") },
        );

        let best = -1;
        let bestDistance = Number.POSITIVE_INFINITY;
        let scanned = 0;
        for (const list of probe) {
            for (const pointIndex of lists[list]) {
                scanned += 1;
                const distance = dist2(query, points[pointIndex]);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = pointIndex;
                }
                yield snap(
                    `Scan point ${pointIndex} from list ${list}: distance squared ${distance.toFixed(2)}.`,
                    3,
                    new Set([`p-${list}-${pointIndex}`]),
                    {
                        query: query.join(","),
                        probe: probe.join(","),
                        scanned,
                        best,
                        bestDistance: Number.isFinite(bestDistance) ? bestDistance : -1,
                    },
                );
            }
        }
        yield snap(
            best < 0
                ? `No candidate in the probed lists for [${query.join(", ")}].`
                : `Best candidate is point ${best} at squared distance ${bestDistance.toFixed(2)}.`,
            4,
            new Set(best < 0 ? [] : [`p-${assignment[best]}-${best}`]),
            {
                query: query.join(","),
                probe: probe.join(","),
                scanned,
                best,
                bestDistance: Number.isFinite(bestDistance) ? bestDistance : -1,
                complete: probe.length === centroids.length,
            },
        );
    }

    yield snap(
        `Done: ${points.length} points in ${centroids.length} lists; a query scans only nprobe = ${nprobe} of them.`,
        5,
        new Set(),
        {},
    );
}

const module: AlgorithmModule = {
    id: "ivf-index",
    name: "Inverted File Index",
    category: "data-structures",
    complexity: { time: "O(n k d) build, O(k d + m d) query", space: "O(n d)" },
    defaultInput: {
        points: [
            [0, 0],
            [0.5, 0.2],
            [1, 0],
            [5, 5],
            [5.2, 4.8],
            [4.8, 5.1],
            [9, 1],
            [8.8, 1.2],
        ],
        centroids: [
            [0.5, 0.1],
            [5, 5],
            [9, 1],
        ],
        nprobe: 2,
        queries: [
            [0.2, 0.1],
            [5, 5],
            [8.9, 1.1],
            [3, 3],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with k centroids and an empty inverted list per centroid",
        "assign each point to its nearest centroid",
        "query q: rank centroids by distance to q",
        "probe the nprobe nearest lists",
        "measure each scanned point against q and keep the best",
        "done: return the best candidate from the probed lists",
    ],
    education: {
        intuition:
            "IVF is a coarse-to-fine index. A small set of centroids summarizes the data, each vector is filed under the centroid it is closest to, and a query first decides which few centroids are worth opening. Only those lists are scanned and the closest vector found there is returned. More probes mean slower queries and higher recall; probing everything is exact.",
        invariants: [
            "Each point is stored in exactly one list.",
            "A point's list is the centroid nearest to it at build time.",
            "The scanned set is the union of the probed lists.",
            "The reported best is the closest scanned point.",
        ],
        correctness:
            "The assignment step is a nearest-centroid partition, so every point is reachable from exactly one list. A query ranks centroids by distance and scans the union of the chosen lists, testing every scanned point with the exact squared distance, so the reported best is the true nearest neighbor within that union. When nprobe equals k the union is all points and the result is exactly the brute-force answer; for smaller nprobe the result is the best of the probed subset by construction.",
        complexityRationale:
            "Assigning each of n points compares it with k centroids in d dimensions, O(n k d). A query ranks k centroids, O(k d), then tests m scanned points, O(m d). Storing the vectors dominates space at O(n d), with one list entry per point.",
        uses: [
            "Approximate nearest-neighbor search in embedding databases",
            "Image and audio retrieval over large vector collections",
            "Candidate generation before an exact reranking stage",
        ],
        references: [
            "Sivic and Zisserman, \"Video Google: A Text Retrieval Approach to Object Matching in Videos\", 2003",
            "Jegou, Douze, and Schmid, \"Product Quantization for Nearest Neighbor Search\", 2011",
        ],
        workedExample:
            "Three centroids at (0.5,0.1), (5,5), and (9,1). Point (0.5,0.2) joins list 0, (5.2,4.8) joins list 1, and (8.8,1.2) joins list 2. Query (8.9,1.1) ranks centroid 2 first and centroid 1 second. With nprobe 2 it scans lists 2 and 1; list 2 contains the true nearest point, so the answer is exact even though list 0 was skipped.",
    },
};

export default module;
