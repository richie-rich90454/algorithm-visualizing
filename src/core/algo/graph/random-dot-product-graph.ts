/**
 * random-dot-product-graph.ts – Random Dot Product Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The random dot product graph gives every vertex a latent vector x(v) in the
 * unit cube. Two vertices are similar when their vectors point in a common
 * direction, measured by the normalized inner product x(u)·x(v)/d, which lies
 * in [0, 1] for nonnegative coordinates. An edge is placed when that similarity
 * reaches a threshold. The construction is a latent-space model: vertices that
 * are close in the hidden geometry become neighbors, so the graph inherits the
 * clustering of the latent points without any explicit community labels.
 *
 * A caller may supply the latent vectors directly, which makes the model fully
 * reproducible, or let a seeded generator draw them.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 · d) – every pair is compared coordinate by coordinate
 *   Space: O(n · d) for the latent vectors plus O(E) for the edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex whose pairs are being tested is YELLOW (comparing).
 *   - Vertices already processed are ORANGE (visited).
 *   - Accepted edges are BLUE (active) and carry their similarity as a label.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The graph is simple and undirected: no self-loops, no repeated edges.
 *   - Raising the threshold can only remove edges (monotonicity).
 *   - The expected adjacency matrix equals the matrix of pairwise inner
 *     products when edges are sampled instead of thresholded.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface RdpInput {
    n?: number;
    dimension?: number;
    threshold?: number;
    seed?: number;
    latents?: number[][];
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RdpInput | null) ?? {};
    const n = Math.max(2, Math.min(20, Math.floor(Number(task.n ?? 6)) || 6));
    const dimension = Math.max(1, Math.min(4, Math.floor(Number(task.dimension ?? 2)) || 2));
    const threshold = Math.max(0, Math.min(1, Number(task.threshold ?? 0.5)));
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const rng = makeRng(seed);
    const labels = Array.from(
        { length: n },
        (_, i) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : ""),
    );
    const nodes = makeGraphNodes(labels);

    const supplied = Array.isArray(task.latents) ? task.latents : null;
    const latents: number[][] = labels.map((_, i) => {
        const row = supplied?.[i];
        if (Array.isArray(row)) {
            return Array.from({ length: dimension }, (_, d) =>
                Math.max(0, Math.min(1, Number(row[d] ?? 0))),
            );
        }
        return Array.from({ length: dimension }, () => rng());
    });

    const similarity = (u: number, v: number): number => {
        let dot = 0;
        for (let d = 0; d < dimension; d += 1) {
            dot += (latents[u]?.[d] ?? 0) * (latents[v]?.[d] ?? 0);
        }
        return Math.max(0, Math.min(1, dot / dimension));
    };

    const edges: Array<{
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }> = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: [],
        description: `Drew ${dimension}-dimensional latent vectors for ${n} vertices in the unit cube.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: {
            n,
            dimension,
            threshold,
            latents: latents.map((row) => row.map((value) => Number(value.toFixed(3)))),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: [],
        description: "Pairwise similarity is the normalized inner product p(u,v) = x(u)·x(v)/d.",
        codeLineNumber: 1,
        layout: "graph",
        meta: { n, dimension, threshold },
    };
    step += 1;

    for (let v = 1; v < n; v += 1) {
        const current = nodes[v];
        if (current) {
            current.state = "comparing";
        }
        for (let u = 0; u < v; u += 1) {
            const p = similarity(u, v);
            if (p >= threshold) {
                edges.push({
                    id: `edge-${labels[u]}-${labels[v]}`,
                    sourceId: `node-${labels[u]}`,
                    targetId: `node-${labels[v]}`,
                    label: p.toFixed(3),
                    state: "active",
                    directed: false,
                });
            }
            yield {
                stepNumber: step,
                entities: nodes.map((node) => ({ ...node })),
                edges: edges.map((edge) => ({ ...edge })),
                description: `Pair ${labels[u]}–${labels[v]}: similarity ${p.toFixed(3)} ${p >= threshold ? "≥" : "<"} ${threshold.toFixed(2)}.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: {
                    u: labels[u] ?? "",
                    v: labels[v] ?? "",
                    similarity: Number(p.toFixed(4)),
                    threshold,
                    edgeCount: edges.length,
                },
            };
            step += 1;
        }
        if (current) {
            current.state = "visited";
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: `All ${(n * (n - 1)) / 2} unordered pairs processed.`,
        codeLineNumber: 3,
        layout: "graph",
        meta: { n, pairs: (n * (n - 1)) / 2, edgeCount: edges.length },
    };
    step += 1;

    for (const node of nodes) {
        node.state = "sorted";
    }
    for (const edge of edges) {
        edge.state = "path";
    }
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: `Done: ${edges.length} edge(s) follow the latent inner products.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: {
            edgeCount: edges.length,
            density: Number((edges.length / ((n * (n - 1)) / 2)).toFixed(3)),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each vertex gets a hidden vector. Two vertices are alike when their vectors point the same way, so the normalized inner product acts as a similarity score. Keeping pairs whose score clears a threshold turns the hidden geometry into edges: points in the same corner of the cube form dense groups, while distant points stay disconnected.",
        invariants: [
            "Every latent coordinate lies in [0, 1], so each similarity lies in [0, 1].",
            "The edge set is symmetric and contains no self-loops or duplicate edges.",
            "A higher threshold yields a subgraph of the edge set produced by a lower threshold.",
        ],
        correctness:
            "For each unordered pair the algorithm computes exactly x(u)·x(v)/d and adds the edge precisely when that value is at least the threshold. Iterating over all u < v covers every pair once, and the pair key never repeats, so the produced graph matches the thresholded similarity matrix by construction.",
        complexityRationale:
            "There are n(n-1)/2 pairs and each similarity costs d multiplications, giving O(n^2·d) time. Storing n vectors of length d and at most n(n-1)/2 edges gives O(n·d + E) space.",
        uses: [
            "Testing community-detection methods on graphs with known latent geometry",
            "Modeling social and citation networks where proximity drives linking",
            "Generating benchmark graphs with controllable density via the threshold",
        ],
        references: [
            "Young and Scheinerman, Random Dot Product Graph Models for Social Networks, 2007",
            "Athreya et al., Statistical Inference on Random Dot Product Graphs, 2018",
        ],
        workedExample:
            "With d = 2 and vertices A = (0.9, 0.1), B = (0.8, 0.2), C = (0.1, 0.9), the similarities are p(A,B) = (0.72 + 0.02)/2 = 0.37 and p(A,C) = (0.09 + 0.09)/2 = 0.09. With threshold 0.3 only the edge A–B appears.",
    },
    id: "random-dot-product-graph",
    name: "Random Dot Product Graph",
    category: "graph",
    complexity: { time: "O(n^2 · d)", space: "O(n · d + E)" },
    defaultInput: {
        n: 6,
        dimension: 2,
        threshold: 0.35,
        seed: 7,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "draw a latent vector x(v) uniformly from [0,1]^d for each vertex",
        "for each pair u < v, compute similarity p(u,v) ← (x(u)·x(v))/d",
        "add edge {u,v}, labeled p(u,v), when p(u,v) ≥ threshold",
        "repeat for every unordered pair of vertices",
        "done: graph whose links follow latent inner products",
    ],
};

export default module;
