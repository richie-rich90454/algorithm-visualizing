/**
 * cut-sparsifier.ts – Cut Sparsifier (Benczúr–Karger Sampling)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cut sparsifier is a sparse weighted graph that preserves the weight of
 * every cut to within a small factor. The Benczúr–Karger construction samples
 * each edge independently with probability proportional to the inverse of its
 * connectivity:
 *
 *     p(e) = min(1, C * ln n / lambda(e)),   lambda(e) = min cut separating e,
 *
 * and keeps a sampled edge with weight w(e) / p(e). The expected weight of
 * every cut then equals the original, and a Chernoff bound shows all cuts are
 * preserved at once with high probability. Here lambda(e) is computed as a
 * max flow between the endpoints of e, which by Menger's theorem is exactly
 * the smallest cut separating them.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E) max-flow computations plus O(E) sampling work
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge whose connectivity is being computed is YELLOW (comparing).
 *   - Sampled edges are GREEN (sorted); dropped edges are RED (swapped).
 *   - The final graph shows the reweighted sparsifier.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Unbiased: every cut has the same expected weight as in the original.
 *   - A deterministic seed makes the sampling reproducible frame for frame.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface WeightedEdge {
    u: number;
    v: number;
    w: number;
}

/**
 * Edmonds-Karp maximum flow on an undirected graph with capacities.
 *
 * @param n Vertex count.
 * @param edges Undirected weighted edges.
 * @param source Source vertex.
 * @param sink Sink vertex.
 * @returns The maximum flow, equal to the minimum cut value.
 */
function maxFlow(n: number, edges: WeightedEdge[], source: number, sink: number): number {
    if (n < 2 || source === sink) return 0;
    const capacity: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const edge of edges) {
        capacity[edge.u]![edge.v] = (capacity[edge.u]?.[edge.v] ?? 0) + edge.w;
        capacity[edge.v]![edge.u] = (capacity[edge.v]?.[edge.u] ?? 0) + edge.w;
    }
    let total = 0;
    for (;;) {
        const parent = new Array<number>(n).fill(-1);
        parent[source] = source;
        const queue: number[] = [source];
        while (queue.length > 0 && parent[sink] === -1) {
            const u = queue.shift() as number;
            for (let v = 0; v < n; v += 1) {
                if (parent[v] === -1 && (capacity[u]?.[v] ?? 0) > 0) {
                    parent[v] = u;
                    queue.push(v);
                }
            }
        }
        if (parent[sink] === -1) {
            break;
        }
        let bottleneck = Infinity;
        for (let v = sink; v !== source; v = parent[v] as number) {
            bottleneck = Math.min(bottleneck, capacity[parent[v] as number]?.[v] ?? 0);
        }
        for (let v = sink; v !== source; v = parent[v] as number) {
            const u = parent[v] as number;
            capacity[u]![v] = (capacity[u]?.[v] ?? 0) - bottleneck;
            capacity[v]![u] = (capacity[v]?.[u] ?? 0) + bottleneck;
        }
        total += bottleneck;
    }
    return total;
}

/**
 * Small deterministic PRNG (mulberry32) so sampling is reproducible.
 *
 * @param seed Initial state.
 * @returns A function yielding numbers in [0, 1).
 */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * The Cut Sparsifier generator.
 *
 * @param input `{ vertices, edges, seed?, constant? }` with weighted edges.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            seed?: number;
            constant?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeTuples: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 3],
        ["B", "D", 5],
        ["C", "D", 1],
        ["C", "E", 4],
        ["D", "E", 2],
    ];
    const seed = task.seed ?? 2024;
    const constant = task.constant ?? 2;
    const n = vertices.length;
    const index = new Map<string, number>(vertices.map((vertex, i) => [vertex, i]));
    const edges: WeightedEdge[] = edgeTuples.map(([u, v, w]) => ({
        u: index.get(u) ?? 0,
        v: index.get(v) ?? 0,
        w,
    }));

    const nodes = makeGraphNodes(vertices);
    const makeEdges = (labels: string[], states: Map<number, EntityState>): VisualEdge[] =>
        edgeTuples.map(([u, v], i) => ({
            id: `edge-${i}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: labels[i] ?? "",
            state: states.get(i) ?? "idle",
            directed: false,
        }));

    let step = 0;
    const frame = (
        line: number,
        description: string,
        labels: string[],
        states: Map<number, EntityState>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const snapshot: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: makeEdges(labels, states),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return snapshot;
    };

    const baseLabels = edgeTuples.map(([, , w]) => String(w));
    yield frame(
        0,
        `Weighted graph with ${n} vertices and ${edges.length} edges – prepare to sample by connectivity.`,
        baseLabels,
        new Map(),
        { vertices: n, edges: edges.length },
    );

    // lambda(e): the minimum cut separating the endpoints of e.
    const connectivity: number[] = [];
    for (let i = 0; i < edges.length; i += 1) {
        const edge = edges[i] as WeightedEdge;
        const lambda = Math.max(1, maxFlow(n, edges, edge.u, edge.v));
        connectivity.push(lambda);
        const states = new Map<number, EntityState>([[i, "comparing"]]);
        yield frame(
            1,
            `Connectivity of edge ${i} (${vertices[edge.u]}–${vertices[edge.v]}): min cut = max flow = ${lambda}.`,
            baseLabels,
            states,
            { edge: i, connectivity: lambda },
        );
    }

    const probabilities = connectivity.map((lambda) =>
        Math.max(0, Math.min(1, (constant * Math.log(Math.max(1, n))) / lambda)),
    );
    const probabilityLabels = edgeTuples.map(
        ([, , w], i) => `${w} → p=${(probabilities[i] ?? 1).toFixed(3)}`,
    );
    yield frame(
        2,
        `Sampling probabilities p(e) = min(1, ${constant}·ln ${n} / λ(e)) – high-connectivity edges are sampled more often.`,
        probabilityLabels,
        new Map(edges.map((_, i) => [i, "visited" as EntityState])),
        { probabilities },
    );

    const random = makeRandom(seed);
    const thresholds = edges.map(() => random());
    yield frame(
        3,
        `Drew ${thresholds.length} deterministic pseudo-random thresholds from seed ${seed}.`,
        edgeTuples.map(([, , w], i) => `${w} : u=${(thresholds[i] ?? 0).toFixed(3)}`),
        new Map(),
        { thresholds, seed },
    );

    const kept: Array<[number, number]> = [];
    const keptWeight = new Map<number, number>();
    for (let i = 0; i < edges.length; i += 1) {
        const edge = edges[i] as WeightedEdge;
        const probability = probabilities[i] ?? 1;
        const threshold = thresholds[i] ?? 0;
        if (threshold < probability) {
            const weight = edge.w / probability;
            kept.push([i, weight]);
            keptWeight.set(i, weight);
            const states = new Map<number, EntityState>([[i, "sorted"]]);
            yield frame(
                4,
                `Edge ${i} sampled (u < p) – kept with reweighted weight ${weight.toFixed(3)}.`,
                baseLabels.map((label, j) => (j === i ? `${label} → ${weight.toFixed(3)}` : label)),
                states,
                { edge: i, weight },
            );
        } else {
            const states = new Map<number, EntityState>([[i, "swapped"]]);
            yield frame(
                5,
                `Edge ${i} not sampled (u ≥ p) – dropped from the sparsifier.`,
                baseLabels,
                states,
                { edge: i, kept: false },
            );
        }
    }

    const sparsifiedLabels = edgeTuples.map(([, , w], i) =>
        keptWeight.has(i) ? `${w}→${(keptWeight.get(i) as number).toFixed(3)}` : "dropped",
    );
    const sparsifiedStates = new Map<number, EntityState>(
        edges.map((_, i) => [i, keptWeight.has(i) ? ("sorted" as EntityState) : "idle"]),
    );
    yield frame(
        6,
        `Done – ${kept.length} of ${edges.length} edges kept; every cut is within 1 ± ε of the original with high probability.`,
        sparsifiedLabels,
        sparsifiedStates,
        {
            kept,
            connectivity,
            probabilities,
            constant,
            seed,
        },
    );
}

/** The Cut Sparsifier module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Cuts made of many parallel edges survive random sampling easily, while a cut that is a single bridge dies if that bridge is dropped. So sample each edge with probability inversely proportional to its connectivity, and reweight survivors by 1/p. Every cut keeps its expected weight, and the variance shrinks with connectivity.",
        invariants: [
            "Each kept edge carries weight w(e) / p(e), so its expected contribution is w(e).",
            "lambda(e) is a minimum cut separating the endpoints of e, so no cut is thinner than that.",
            "Every cut has expected sparsified weight equal to its original weight.",
        ],
        correctness:
            "For a fixed cut, the sparsified weight is a sum of independent random variables with mean equal to the original cut weight. A Chernoff bound bounds the deviation in terms of the sum of variances, which the connectivity-based probabilities keep small for every cut simultaneously with high probability. Taking a union bound over at most 2^(n-1) cuts gives the all-cuts guarantee.",
        complexityRationale:
            "One max flow per edge costs O(E) max-flow computations; each Edmonds-Karp run is O(V * E^2) on this small graph. Sampling, reweighting, and frame construction are linear. The graph and residual matrices use O(V + E) and O(V^2) space.",
        uses: [
            "Speeding up cut and flow computations on huge graphs",
            "Sketching a graph while preserving its cut structure",
            "Preconditioning for graph Laplacian solvers",
        ],
        references: [
            'Benczúr and Karger, "Approximating s-t Minimum Cuts in O(n^2) Time", STOC 1996',
            'Fung, Hariharan, Harvey, Panigrahi, "A General Framework for Graph Sparsification", 2011',
        ],
        workedExample:
            "An edge of weight 4 with connectivity 8 gets p = min(1, 2·ln 5 / 8) ≈ 0.40. When sampled it carries weight 10, so the cuts it crosses keep expected weight 4. The Chernoff bound over all cuts keeps each one within 1 ± ε with high probability.",
    },
    id: "cut-sparsifier",
    name: "Cut Sparsifier",
    category: "flow",
    complexity: { time: "O(E) max-flow calls", space: "O(V²)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 3],
            ["B", "D", 5],
            ["C", "D", 1],
            ["C", "E", 4],
            ["D", "E", 2],
        ],
        seed: 2024,
        constant: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the weighted graph with n vertices and m edges",
        "for each edge e = (u, v): λ(e) ← min u–v cut = max flow",
        "set sampling probability p(e) = min(1, C·ln n / λ(e))",
        "draw a deterministic pseudo-random threshold u(e) in [0, 1)",
        "if u(e) < p(e): keep e with weight w(e) / p(e)",
        "otherwise drop e from the sparsifier",
        "done: every cut is preserved within 1 ± ε",
    ],
};

export default module;
