/**
 * hnsw.ts - Hierarchical Navigable Small World Nearest-Neighbor Search
 *
 * HNSW builds a multi-layer proximity graph. Every point lives on layer zero,
 * and a geometrically shrinking random subset is promoted to higher, sparser
 * layers. Insertion greedily descends the upper layers to a good entry point,
 * then at each layer connects the new point to its nearest explored neighbors
 * and prunes every affected list back to M entries. A query does the same:
 * cheap greedy descent on the sparse layers, then a best-first beam search of
 * width ef on layer zero. The hierarchy makes the hop count logarithmic while
 * the small-world links keep distant regions reachable.
 *
 * Time:  O(n log n * M) construction, O(log n + ef) per query in practice
 * Space: O(n * M) edges across all layers
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualEdge,
    VisualFrame,
} from "@/types";

interface HnswInput {
    points?: number[][];
    query?: number[];
    m?: number;
    ef?: number;
    seed?: number;
}

const MAX_LEVEL = 3;

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function distance(a: number[], b: number[]): number {
    const length = Math.min(a.length, b.length);
    let sum = 0;
    for (let i = 0; i < length; i += 1) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        sum += diff * diff;
    }
    return Math.sqrt(sum);
}

interface Candidate {
    node: number;
    dist: number;
}

function searchLayer(
    query: number[],
    entries: number[],
    ef: number,
    layer: number,
    adjacency: number[][][],
    points: number[][],
): { nearest: number[]; visited: number[] } {
    const visited = new Set<number>(entries);
    const visitedOrder: number[] = entries.slice();
    const candidates: Candidate[] = entries.map((node) => ({
        node,
        dist: distance(query, points[node] ?? []),
    }));
    const results: Candidate[] = candidates.map((candidate) => ({ ...candidate }));
    candidates.sort((a, b) => a.dist - b.dist);
    results.sort((a, b) => a.dist - b.dist);

    while (candidates.length > 0) {
        const current = candidates.shift()!;
        const worst = results[results.length - 1];
        if (worst && current.dist > worst.dist && results.length >= ef) break;
        for (const neighbor of adjacency[layer]?.[current.node] ?? []) {
            if (visited.has(neighbor)) continue;
            visited.add(neighbor);
            visitedOrder.push(neighbor);
            const dist = distance(query, points[neighbor] ?? []);
            const worstNow = results[results.length - 1];
            if (results.length < ef || (worstNow && dist < worstNow.dist)) {
                candidates.push({ node: neighbor, dist });
                candidates.sort((a, b) => a.dist - b.dist);
                results.push({ node: neighbor, dist });
                results.sort((a, b) => a.dist - b.dist);
                if (results.length > ef) results.pop();
            }
        }
    }
    return { nearest: results.map((entry) => entry.node), visited: visitedOrder };
}

function greedyNearest(
    query: number[],
    entry: number,
    layer: number,
    adjacency: number[][][],
    points: number[][],
): number {
    let current = entry;
    let best = distance(query, points[current] ?? []);
    let improved = true;
    while (improved) {
        improved = false;
        for (const neighbor of adjacency[layer]?.[current] ?? []) {
            const dist = distance(query, points[neighbor] ?? []);
            if (dist < best) {
                best = dist;
                current = neighbor;
                improved = true;
            }
        }
    }
    return current;
}

function layerEdges(adjacency: number[][][], layer: number): Array<[number, number]> {
    const seen = new Set<string>();
    const edges: Array<[number, number]> = [];
    for (let a = 0; a < (adjacency[layer]?.length ?? 0); a += 1) {
        for (const b of adjacency[layer]?.[a] ?? []) {
            if (a === b) continue;
            const lo = Math.min(a, b);
            const hi = Math.max(a, b);
            const key = `${lo}-${hi}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push([lo, hi]);
        }
    }
    return edges;
}

function makeFrame(
    step: number,
    points: number[][],
    edges: Array<[number, number]>,
    states: EntityState[],
    description: string,
    codeLine: number,
    meta: Record<string, MetaValue>,
): VisualFrame {
    const entities: VisualEntity[] = points.map((point, index) => ({
        id: `point-${index}`,
        type: "node" as const,
        label: `p${index}`,
        value: point,
        state: states[index] ?? "idle",
        x: point[0] ?? 0,
        y: point[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
    const visualEdges: VisualEdge[] = edges.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `point-${a}`,
        targetId: `point-${b}`,
        label: "",
        state: (states[a] === "visited" && states[b] === "visited"
            ? "path"
            : "idle") as EntityState,
        directed: false,
    }));
    return {
        stepNumber: step,
        entities,
        edges: visualEdges,
        description,
        codeLineNumber: codeLine,
        layout: "graph",
        meta,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HnswInput | null) ?? {};
    const rawPoints = Array.isArray(task.points) ? task.points : [];
    const points =
        rawPoints.length >= 3
            ? rawPoints.map((point) =>
                  Array.isArray(point) ? point.map(Number) : [Number(point), 0],
              )
            : [
                  [0, 0],
                  [0.3, 0.1],
                  [-0.2, 0.2],
                  [0.1, -0.2],
                  [3, 3],
                  [3.2, 3.1],
                  [2.8, 2.9],
                  [3.1, 2.8],
                  [-3, 2],
                  [-3.2, 2.1],
                  [-2.8, 1.9],
                  [-3.1, 2.2],
              ];
    const query =
        Array.isArray(task.query) && task.query.length > 0 ? task.query.map(Number) : [0.2, 0.1];
    const m = Math.min(16, Math.max(2, Math.floor(Number(task.m ?? 4)) || 4));
    const ef = Math.min(64, Math.max(m, Math.floor(Number(task.ef ?? 6)) || 6));
    const seed = Math.floor(Number(task.seed ?? 42)) || 42;
    const n = points.length;
    const rng = makeRng(seed);
    const levelMultiplier = 1 / Math.log(m);

    const levels: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const u = Math.max(1e-9, rng());
        levels.push(Math.min(MAX_LEVEL, Math.floor(-Math.log(u) * levelMultiplier)));
    }
    const maxLevel = Math.max(...levels);
    const adjacency: number[][][] = Array.from({ length: maxLevel + 1 }, () =>
        Array.from({ length: n }, () => [] as number[]),
    );

    const insertionSnapshots: Array<{ step: number; edges: Array<[number, number]> }> = [];
    let entry = 0;
    let currentMax = levels[0] ?? 0;
    let firstDescent: { entry: number; layer: number } | undefined;
    let firstNearest: { layer: number; nearest: number[] } | undefined;
    for (let i = 1; i < n; i += 1) {
        const level = levels[i] ?? 0;
        let ep = entry;
        for (let lc = currentMax; lc > level; lc -= 1)
            ep = greedyNearest(points[i] ?? [], ep, lc, adjacency, points);
        if (i === 1) firstDescent = { entry: ep, layer: Math.min(level, currentMax) };
        for (let lc = Math.min(level, currentMax); lc >= 0; lc -= 1) {
            const { nearest } = searchLayer(
                points[i] ?? [],
                [ep],
                Math.max(m, 10),
                lc,
                adjacency,
                points,
            );
            if (i === 1 && firstNearest === undefined)
                firstNearest = { layer: lc, nearest: nearest.slice() };
            const selected = nearest.slice(0, m);
            adjacency[lc]![i] = Array.from(new Set(selected));
            for (const neighbor of selected) adjacency[lc]![neighbor]!.push(i);
            for (const neighbor of selected) {
                const sorted = Array.from(new Set(adjacency[lc]![neighbor]!));
                sorted.sort(
                    (a, b) =>
                        distance(points[neighbor] ?? [], points[a] ?? []) -
                        distance(points[neighbor] ?? [], points[b] ?? []),
                );
                adjacency[lc]![neighbor] = sorted.slice(0, m);
            }
            adjacency[lc]![i] = Array.from(new Set(adjacency[lc]![i]!)).filter((neighbor) =>
                adjacency[lc]![neighbor]?.includes(i),
            );
            if (adjacency[lc]![i]!.length === 0 && selected.length > 0) {
                const closest = selected[0]!;
                adjacency[lc]![i] = [closest];
                adjacency[lc]![closest]!.push(i);
            }
            if (nearest.length > 0) ep = nearest[0]!;
        }
        if (level > currentMax) {
            currentMax = level;
            entry = i;
        }
        insertionSnapshots.push({ step: i, edges: layerEdges(adjacency, 0) });
    }

    // Query: greedy descent through the upper layers, then a beam search on layer zero.
    let ep = entry;
    const descentPath: number[] = [ep];
    for (let lc = currentMax; lc >= 1; lc -= 1) {
        ep = greedyNearest(query, ep, lc, adjacency, points);
        descentPath.push(ep);
    }
    const { nearest, visited } = searchLayer(query, [ep], ef, 0, adjacency, points);
    const found = nearest[0] ?? ep;
    const distances = points.map((point) => distance(query, point));
    const exact = Math.min(...distances);
    const finalEdges = layerEdges(adjacency, 0);
    const exactNode = distances.indexOf(exact);

    const base = {
        points,
        levels,
        m,
        ef,
        seed,
        query,
        entry,
        maxLevel,
        visited,
        descentPath,
        found,
        foundDistance: distances[found] ?? 0,
        exactDistance: exact,
        exactNode,
        neighbors: (adjacency[0] ?? []).map((list) => list.slice()),
    };

    const idle: EntityState[] = Array.from({ length: n }, () => "idle");
    yield makeFrame(
        0,
        points,
        [],
        idle,
        `Build HNSW over ${n} points with M = ${m} and ef = ${ef}; levels ${levels.join(", ")}.`,
        0,
        base,
    );

    let step = 1;
    yield makeFrame(
        step,
        points,
        [],
        points.map((_p, i) => ((levels[i] ?? 0) > 0 ? "visited" : "idle")),
        `Assigned random levels: ${levels.join(", ")}; maximum level ${maxLevel}.`,
        1,
        { ...base, levels: levels.slice() },
    );
    step += 1;
    yield makeFrame(
        step,
        points,
        [],
        points.map((_p, i) => (i === entry ? "pivot" : "idle")),
        `The first point p${entry} becomes the entry point.`,
        2,
        { ...base, entry },
    );
    step += 1;
    for (const snapshot of insertionSnapshots) {
        const states: EntityState[] = Array.from({ length: n }, (_unused, index) =>
            index === snapshot.step ? "pivot" : index < snapshot.step ? "visited" : "idle",
        );
        if (snapshot.step === 1 && firstDescent) {
            yield makeFrame(
                step,
                points,
                [],
                states,
                `For each remaining point p${snapshot.step}: descend from the entry point through the sparse upper layers.`,
                3,
                { ...base, inserted: snapshot.step },
            );
            step += 1;
            const descentStates: EntityState[] = Array.from({ length: n }, (_unused, index) =>
                index === snapshot.step
                    ? "pivot"
                    : index === firstDescent?.entry
                      ? "comparing"
                      : "idle",
            );
            yield makeFrame(
                step,
                points,
                layerEdges(adjacency, firstDescent.layer),
                descentStates,
                `Greedy descent reached p${firstDescent.entry}, a close entry on layer ${firstDescent.layer}.`,
                4,
                { ...base, inserted: snapshot.step, entryFor: firstDescent.entry },
            );
            step += 1;
        }
        if (snapshot.step === 1 && firstNearest) {
            const nearestStates: EntityState[] = Array.from({ length: n }, (_unused, index) =>
                index === snapshot.step
                    ? "pivot"
                    : firstNearest?.nearest.includes(index)
                      ? "visited"
                      : "idle",
            );
            yield makeFrame(
                step,
                points,
                layerEdges(adjacency, firstNearest.layer),
                nearestStates,
                `Layer ${firstNearest.layer}: the ef search collected ${firstNearest.nearest.length} candidate neighbor(s) for p${snapshot.step}.`,
                5,
                { ...base, inserted: snapshot.step, nearest: firstNearest.nearest },
            );
            step += 1;
        }
        yield makeFrame(
            step,
            points,
            snapshot.edges,
            states,
            `Insert p${snapshot.step} (level ${levels[snapshot.step] ?? 0}); connect to the nearest neighbors and prune every list to M. Layer-0 graph now has ${snapshot.edges.length} edges.`,
            6,
            { ...base, inserted: snapshot.step },
        );
        step += 1;
    }

    const visitedStates: EntityState[] = Array.from({ length: n }, (_unused, index) =>
        index === found ? "sorted" : visited.includes(index) ? "visited" : "idle",
    );
    yield makeFrame(
        step,
        points,
        finalEdges,
        visitedStates,
        `Descend from p${entry} through ${descentPath.length} level(s), then expand ef = ${ef} candidates on layer 0.`,
        7,
        { ...base, phase: "search" },
    );
    step += 1;

    yield makeFrame(
        step,
        points,
        finalEdges,
        visitedStates,
        `Nearest found p${found} at distance ${(distances[found] ?? 0).toFixed(4)} (exact p${exactNode} at ${exact.toFixed(4)}); ${visited.length} nodes visited.`,
        8,
        { ...base, phase: "done", done: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Searching a flat list is exact but linear. Searching a graph of near neighbors is fast but can get trapped in a local pocket. HNSW gets both: keep a stack of graphs where the top layers are sparse long-range highways and the bottom layer is dense and local. A query sails across the top layers to the right region, then zooms in on layer zero where the fine-grained neighbors live.",
        invariants: [
            "Every point appears on layer zero, and a point's presence on a layer implies presence on every layer below it.",
            "Each node keeps at most M neighbors per layer after pruning.",
            "The beam search only visits a node once and always returns the best-scoring node it saw.",
            "The reported nearest distance is never smaller than the exact nearest distance.",
        ],
        correctness:
            "The search is approximate by design, but it is sound: it can only return a point it actually visited, and it returns the closest of those, so its distance is an upper bound on the true nearest distance. The hierarchy gives expected logarithmic hops because each layer behaves like a navigable small world with logarithmic greedy path length. The test checks that the found point is the closest among the visited set, that every edge references a real node, that there are no self-loops or duplicate edges, and that repeated runs match exactly.",
        complexityRationale:
            "Insertion searches a bounded candidate set at each of O(log n) levels and prunes M-long lists, giving O(n log n M) expected work. A query descends O(log n) layers greedily and then expands at most ef candidates on layer zero, so it is O(log n + ef) in practice. Storing M edges per node per layer uses O(n M) space.",
        uses: [
            "Vector databases and semantic search over embeddings",
            "Recommendation retrieval where millions of items must be ranked in milliseconds",
            "Deduplication and image similarity pipelines that need approximate nearest neighbors",
        ],
        references: [
            "Malkov and Yashunin, Efficient and Robust Approximate Nearest Neighbor Search Using HNSW, IEEE TPAMI, 2020",
            "Malkov et al., Approximate Nearest Neighbor Search Small World Graph, 2014",
            "Kleinberg, Navigation in a Small World, Nature, 2000",
        ],
        workedExample:
            "Twelve points form three tight clusters. The query sits inside the first cluster. Descent through a sparse upper layer lands near the cluster, and the layer-zero beam search then walks from point to point, visiting a handful of nodes before it settles on the closest one at distance about 0.1. A brute-force scan would compare all twelve distances; HNSW compares far fewer.",
    },
    id: "hnsw",
    name: "HNSW Nearest-Neighbor Search",
    category: "ml-ai",
    complexity: { time: "O(n log n * M) build, O(log n + ef) query", space: "O(n * M)" },
    defaultInput: {
        points: [
            [0, 0],
            [0.3, 0.1],
            [-0.2, 0.2],
            [0.1, -0.2],
            [3, 3],
            [3.2, 3.1],
            [2.8, 2.9],
            [3.1, 2.8],
            [-3, 2],
            [-3.2, 2.1],
            [-2.8, 1.9],
            [-3.1, 2.2],
        ],
        query: [0.2, 0.1],
        m: 4,
        ef: 6,
        seed: 42,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the points, the query, M, ef and the seed",
        "assign every point a random maximum layer from a geometric distribution",
        "make the first point the entry point",
        "for each remaining point",
        "greedily descend the upper layers to a close entry",
        "on each layer from its level down to zero run the ef search",
        "connect to the M nearest and prune every neighbor list to M",
        "if it reached a new top layer make it the entry point",
        "search: descend greedily, then run the ef beam on layer zero; then report the nearest neighbor found",
    ],
};

export default module;
