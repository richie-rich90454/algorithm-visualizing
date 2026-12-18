/**
 * stochastic-block-model.ts – Stochastic Block Model Sampler
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The stochastic block model is the canonical generative model for graphs
 * with community structure. Every vertex is first assigned to a block, then
 * each unordered pair is connected independently: with probability p_in when
 * the two vertices share a block and p_out otherwise. When p_in > p_out the
 * sampled graph has dense communities with sparse links between them, which
 * is exactly the signal that community-detection algorithms try to recover.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2) – one random draw per pair
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being decided is YELLOW (comparing).
 *   - Vertices in the same block as the first endpoint are ORANGE (visited).
 *   - Accepted edges are BLUE (active); the final graph is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With p_in = 1 and p_out = 0 the result is a disjoint union of cliques.
 *   - With p_in = 0 and p_out = 1 the result is a complete multipartite graph.
 *   - The expected degree of a vertex depends on its block size.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_INPUT = { n: 7, blocks: 3, pIn: 0.7, pOut: 0.15, seed: 7 };

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            n?: number;
            blocks?: number;
            pIn?: number;
            pOut?: number;
            seed?: number;
        } | null) ?? {};
    const n = Math.max(0, Math.min(12, Math.floor(task.n ?? DEFAULT_INPUT.n)));
    const blocks = Math.max(1, Math.min(n || 1, Math.floor(task.blocks ?? DEFAULT_INPUT.blocks)));
    const pIn = Math.max(0, Math.min(1, task.pIn ?? DEFAULT_INPUT.pIn));
    const pOut = Math.max(0, Math.min(1, task.pOut ?? DEFAULT_INPUT.pOut));
    const seed = Math.floor(task.seed ?? DEFAULT_INPUT.seed);

    const labels = Array.from({ length: n }, (_, i) => String(i));
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["0"]);
    const blockOf = new Map<string, number>(labels.map((label, i) => [label, i % blocks]));
    for (const node of nodes) {
        const label = String(node.value);
        node.metadata["block"] = blockOf.get(label) ?? 0;
    }
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edges: VisualEdge[] = [];
    const random = mulberry32(seed);

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    yield snap(`Assigned ${n} vertices to ${blocks} block(s).`, 0, {
        vertices: n,
        blocks,
        pIn,
        pOut,
        seed,
    });
    step += 1;

    if (n === 0) {
        yield snap("No vertices – the sampled graph is empty.", 4, { edges: 0 });
        return;
    }

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const a = labels[i] as string;
            const b = labels[j] as string;
            const blockA = blockOf.get(a) ?? 0;
            const blockB = blockOf.get(b) ?? 0;
            const same = blockA === blockB;

            for (const node of nodes) {
                const label = String(node.value);
                node.state =
                    label === a || label === b
                        ? "comparing"
                        : (blockOf.get(label) ?? 0) === blockA
                          ? "visited"
                          : "unvisited";
            }
            yield snap(`Considering the pair (${a}, ${b}).`, 1, { pair: `${a}-${b}` });
            step += 1;

            const p = same ? pIn : pOut;
            yield snap(
                same
                    ? `${a} and ${b} share block ${blockA}, so p = p_in = ${p}.`
                    : `${a} is in block ${blockA} and ${b} in block ${blockB}, so p = p_out = ${p}.`,
                2,
                { p, sameBlock: same },
            );
            step += 1;

            const r = random();
            const accepted = r < p;
            if (accepted) {
                edges.push({
                    id: `edge-${i}-${j}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: same ? "in" : "out",
                    state: "active",
                    directed: false,
                });
            }
            yield snap(
                `Drew r = ${r.toFixed(4)}: ${accepted ? "added" : "did not add"} the edge (${a}, ${b}).`,
                3,
                { r: Math.round(r * 10000) / 10000, accepted },
            );
            step += 1;
        }
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    for (const edge of edges) {
        edge.state = "path";
    }
    const within = edges.filter((edge) => edge.label === "in").length;
    yield snap("Done: the sampled stochastic block graph.", 4, {
        edges: edges.length,
        withinBlockEdges: within,
        crossBlockEdges: edges.length - within,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Community structure means vertices fall into groups that are densely connected inside and sparsely connected between. The stochastic block model makes this precise: assign a block to each vertex, then flip a biased coin for every pair, using one bias inside blocks and another across them.",
        invariants: [
            "Each pair of vertices is decided independently.",
            "Every vertex belongs to exactly one block.",
            "When p_in exceeds p_out, expected internal density exceeds external density.",
        ],
        correctness:
            "The sampler visits every unordered pair exactly once, chooses the correct probability from the block assignment, and compares a uniform draw against it, which realizes the model's independent Bernoulli decisions. Extreme settings are easy to verify: p_in = 1 with p_out = 0 keeps exactly the within-block pairs, giving disjoint cliques, and the opposite setting keeps exactly the between-block pairs.",
        complexityRationale:
            "There are V(V−1)/2 pairs and each costs one random draw and constant bookkeeping, so time is O(V^2). Storing the vertices and the accepted edges costs O(V + E) space.",
        uses: [
            "Benchmarking community-detection algorithms",
            "Modeling social, citation, and biological networks",
            "Generating planted-partition test instances",
        ],
        references: [
            "Holland, Laskey, Leinhardt, Stochastic blockmodels for social networks (1983)",
            "Abbe, Community detection and stochastic block models (2018)",
        ],
        workedExample:
            "With six vertices in two blocks of three, p_in = 1 and p_out = 0 gives two triangles, while p_in = 0 and p_out = 1 gives K_{3,3}. A mixed setting such as p_in = 0.7 and p_out = 0.15 usually keeps the two triangles denser than the links between them.",
    },
    id: "stochastic-block-model",
    name: "Stochastic Block Model",
    category: "graph",
    complexity: { time: "O(V²)", space: "O(V + E)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "graph",
    run,
    pseudocode: [
        "assign each vertex to a block",
        "for every unordered pair of vertices",
        "set p to p_in when the blocks match, otherwise p_out",
        "draw r uniformly and add the edge when r < p",
        "done: the sampled stochastic block graph",
    ],
};

export default module;
