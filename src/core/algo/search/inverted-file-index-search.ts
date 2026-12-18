/**
 * inverted-file-index-search.ts - Inverted File Index Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A vector-search index built from coarse clustering, often abbreviated IVF.
 * The points are partitioned around a small number of centroids learned with
 * Lloyd's k-means iterations, and each centroid owns an inverted list of the
 * points assigned to it. A query is answered by ranking the centroids by
 * distance, probing only the nearest few lists, and returning the closest
 * candidate found there.
 *
 * Probing fewer lists is faster but approximate: the true nearest neighbor is
 * only guaranteed when every list is probed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * lists * iterations) to build, O(probes * listSize) per query
 *   Space: O(n) for the inverted lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are bars; the query is reported in the caption and metadata.
 *   - Points whose assignment changed are RED (swapped).
 *   - Points in a probed list are BLUE (visited).
 *   - The returned nearest candidate is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg =
        (input as { points?: number[]; query?: number; lists?: number; probes?: number } | null) ??
        {};
    const points = Array.isArray(cfg.points)
        ? [...(cfg.points as number[])]
        : [3, 8, 15, 16, 22, 27, 30, 34];
    const query = Number.isFinite(cfg.query) ? (cfg.query as number) : 17;
    const n = points.length;

    let step = 0;
    let assignments: number[] = [];
    let centroids: number[] = [];
    let candidatesScanned = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(points, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            query,
            centroids: centroids.map((c) => Math.round(c * 100) / 100).join(","),
            candidatesScanned,
            ...extra,
        },
    });

    yield frame(new Map(), `Search ${query} among ${n} points using an inverted file index.`, 0);
    step += 1;

    if (n === 0) {
        yield frame(new Map(), "No points to index; nothing can be returned.", 7, {
            found: -1,
            distance: -1,
        });
        return;
    }

    const listCount = Math.max(1, Math.min(6, Math.floor(cfg.lists ?? 3), n));
    const probeCount = Math.max(1, Math.min(listCount, Math.floor(cfg.probes ?? 1)));
    const sorted = [...points].sort((a, b) => a - b);
    centroids = Array.from(
        { length: listCount },
        (_, i) => sorted[Math.min(n - 1, Math.floor(((i + 0.5) * n) / listCount))] as number,
    );
    assignments = new Array<number>(n).fill(0);

    yield frame(
        new Map(),
        `Initialize ${listCount} centroids at ${centroids.map((c) => c.toFixed(1)).join(", ")}.`,
        1,
    );
    step += 1;

    for (let iteration = 1; iteration <= 4; iteration += 1) {
        const sums = new Array<number>(listCount).fill(0);
        const sizes = new Array<number>(listCount).fill(0);
        const previous = [...assignments];
        let changed = 0;
        for (let index = 0; index < n; index += 1) {
            let best = 0;
            for (let c = 1; c < listCount; c += 1) {
                if (
                    Math.abs((points[index] as number) - (centroids[c] as number)) <
                    Math.abs((points[index] as number) - (centroids[best] as number))
                ) {
                    best = c;
                }
            }
            if (assignments[index] !== best) {
                changed += 1;
            }
            assignments[index] = best;
            sums[best] = (sums[best] as number) + (points[index] as number);
            sizes[best] = (sizes[best] as number) + 1;
        }
        for (let c = 0; c < listCount; c += 1) {
            if ((sizes[c] as number) > 0) {
                centroids[c] = (sums[c] as number) / (sizes[c] as number);
            }
        }
        const states = new Map<number, EntityState>();
        for (let index = 0; index < n; index += 1) {
            if (assignments[index] !== previous[index]) {
                states.set(index, "swapped");
            }
        }
        yield frame(
            states,
            `Iteration ${iteration}: ${changed} assignments changed; centroids now ${centroids.map((c) => c.toFixed(1)).join(", ")}.`,
            2,
            { iteration, changed },
        );
        step += 1;
    }

    const buckets: number[][] = Array.from({ length: listCount }, () => []);
    for (let index = 0; index < n; index += 1) {
        (buckets[assignments[index] as number] as number[]).push(index);
    }
    yield frame(
        new Map(),
        `Build ${listCount} inverted lists: ${buckets.map((bucket) => bucket.length).join(", ")} points each.`,
        3,
        { lists: buckets.map((bucket) => bucket.length).join(",") },
    );
    step += 1;

    const ranked = centroids
        .map((centroid, index) => ({ index, distance: Math.abs(centroid - query) }))
        .sort((a, b) => a.distance - b.distance || a.index - b.index);

    yield frame(
        new Map(),
        `Rank centroids by distance to ${query}: ${ranked.map((r) => `${r.index}@${r.distance.toFixed(1)}`).join(", ")}.`,
        4,
    );
    step += 1;

    const candidates = new Set<number>();
    for (let probe = 0; probe < probeCount; probe += 1) {
        const list = ranked[probe] as { index: number; distance: number };
        for (const index of buckets[list.index] as number[]) {
            candidates.add(index);
            candidatesScanned += 1;
        }
        const states = new Map<number, EntityState>();
        for (const index of candidates) {
            states.set(index, "visited");
        }
        yield frame(
            states,
            `Probe list ${list.index} (centroid ${(centroids[list.index] as number).toFixed(1)}); ${candidates.size} candidates so far.`,
            5,
            { probe: probe + 1, probedList: list.index },
        );
        step += 1;
    }

    let found = -1;
    let bestDistance = Infinity;
    for (const index of candidates) {
        const distance = Math.abs((points[index] as number) - query);
        if (distance < bestDistance) {
            bestDistance = distance;
            found = index;
        }
    }
    yield frame(
        found >= 0 ? new Map([[found, "highlight"]]) : new Map(),
        found >= 0
            ? `Closest candidate is ${points[found]} at distance ${bestDistance.toFixed(2)}.`
            : "No candidates were scanned.",
        6,
        { found, distance: Number.isFinite(bestDistance) ? bestDistance : -1 },
    );
    step += 1;

    yield frame(
        found >= 0 ? new Map([[found, "sorted"]]) : new Map(),
        found >= 0
            ? `Done: returning point ${points[found]} for query ${query} after scanning ${candidatesScanned} candidates.`
            : `Done: no point available for query ${query}.`,
        7,
        { found, distance: Number.isFinite(bestDistance) ? bestDistance : -1, probes: probeCount },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Group similar points around a few centers first. A query only has to look at the groups whose centers are close, so most of the data set is skipped. This is the classic inverted file index used by vector databases: coarse quantization for pruning, exact distances for the shortlist.",
        invariants: [
            "Every point belongs to exactly one inverted list.",
            "Centroids are the means of their assigned points after each Lloyd step.",
            "The probed lists are the nprobe closest centroids to the query.",
            "The returned candidate is the closest point among those probed.",
        ],
        correctness:
            "The final answer is correct with respect to the scanned candidate set because the closest distance is tracked exhaustively over it. When all lists are probed, the candidate set is every point, so the answer equals brute-force nearest-neighbor search. When fewer lists are probed, the answer is approximate: its distance can only be larger than or equal to the true nearest distance.",
        complexityRationale:
            "Assigning n points to L centroids for T Lloyd iterations costs O(n L T). Building lists is O(n) and a query costs O(L log L) to rank centroids plus O(probes * averageListSize) distance checks. The lists store each point once, so space is O(n).",
        uses: [
            "Approximate nearest-neighbor search in embedding databases",
            "Image and audio retrieval with pre-trained features",
            "Recommender candidate generation over item vectors",
            "Teaching coarse quantization versus graph-based indexes",
        ],
        references: [
            "Jegou, Douze, and Schmid, Product Quantization for Nearest Neighbor Search, IEEE TPAMI, 2011",
            "Sivic and Zisserman, Video Google: A Text Retrieval Approach to Object Matching in Videos, ICCV 2003",
            "Johnson, Douze, and Jegou, Billion-scale Similarity Search with GPUs, IEEE Transactions on Big Data, 2019",
        ],
        workedExample:
            "For points [3, 8, 15, 16, 22, 27, 30, 34] and three lists, Lloyd iterations settle on centers near 5.5, 15.5, and 31. A query of 17 ranks the middle center first, probes its list [15, 16], and returns 16 at distance 1, which is also the true nearest neighbor.",
    },
    id: "inverted-file-index-search",
    name: "Inverted File Index Search",
    category: "searching",
    complexity: { time: "O(n L T + probes · listSize)", space: "O(n)" },
    defaultInput: { points: [3, 8, 15, 16, 22, 27, 30, 34], query: 17, lists: 3, probes: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the points and the query",
        "initialize the list centroids",
        "assign every point to its nearest centroid and recompute the centroids",
        "build one inverted list per centroid",
        "rank the centroids by distance to the query",
        "scan the nearest nprobe lists for candidates",
        "keep the candidate closest to the query",
        "done: report the nearest candidate found",
    ],
};

export default module;
