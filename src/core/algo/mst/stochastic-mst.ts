/**
 * stochastic-mst.ts – Expected MST Weight under Edge Failures
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each edge of a graph survives independently with its own probability p_e.
 * The surviving edges form a random subgraph, and we want the exact expected
 * weight of its minimum spanning tree, counting a disconnected subgraph as
 * weight 0. Enumerating every edge subset is exponential but exact, which is
 * ideal for a small teaching graph:
 *
 *     E[W] = Σ_S  P(S) · MST(S),
 *     P(S) = Π_{e∈S} p_e · Π_{e∉S} (1 − p_e).
 *
 * The same enumeration also yields the probability that the network stays
 * connected, so the module reports both numbers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E · (E log E + E·α(V))) worst case
 *   Space: O(V + E) plus the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are NODE circles, edges are weighted EDGE records.
 *   - Edges present in the current subset are BLUE (active).
 *   - Edges chosen by Kruskal inside that subset are CYAN (path).
 *   - Absent edges stay gray (idle).
 *   - Vertices in the current MST are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every subset probability is a product of p_e or 1 − p_e and lies in [0,1].
 *   - All subset probabilities sum to 1.
 *   - With p_e = 1 for every edge the expectation equals the ordinary MST.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type ProbEdge = [string, string, number, number];

const DEFAULT_VERTICES = ["A", "B", "C", "D"];
const DEFAULT_EDGES: ProbEdge[] = [
    ["A", "B", 2, 0.9],
    ["B", "C", 1, 0.8],
    ["C", "D", 3, 0.7],
    ["A", "D", 8, 0.6],
    ["A", "C", 5, 0.5],
];

interface SubsetOutcome {
    weight: number;
    connected: boolean;
    chosen: number[];
}

/** Kruskal on the present edges of one subset. */
function kruskal(
    vertices: string[],
    edges: ProbEdge[],
    present: number[],
): SubsetOutcome {
    const index = new Map(vertices.map((label, i) => [label, i]));
    const parent = vertices.map((_, i) => i);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
    const chosen: number[] = [];
    let weight = 0;
    const ordered = [...present].sort((a, b) => (edges[a]?.[2] ?? 0) - (edges[b]?.[2] ?? 0));
    for (const e of ordered) {
        const [a, b, w] = edges[e] as ProbEdge;
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia === undefined || ib === undefined) {
            continue;
        }
        const ra = find(ia);
        const rb = find(ib);
        if (ra === rb) {
            continue;
        }
        parent[ra] = rb;
        chosen.push(e);
        weight += w;
    }
    const roots = new Set(vertices.map((_, i) => find(i)));
    return { weight: roots.size === 1 ? weight : 0, connected: roots.size === 1, chosen };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: ProbEdge[] } | null) ?? {};
    const vertices = task.vertices ?? DEFAULT_VERTICES;
    const raw = task.edges ?? DEFAULT_EDGES;
    const edges: ProbEdge[] = raw.map(([a, b, w, p]) => [a, b, w, Math.min(1, Math.max(0, p))]);

    let step = 0;
    let expected = 0;
    let connectionProbability = 0;

    const nodes = (states: Map<string, EntityState> = new Map()): VisualEntity[] =>
        vertices.map((label) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: states.get(label) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label },
        }));

    const visualEdges = (states: Map<number, EntityState> = new Map()): VisualEdge[] =>
        edges.map(([a, b, w], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(w),
            state: states.get(index) ?? "idle",
            directed: false,
        }));

    const frame = (
        description: string,
        codeLineNumber: number,
        edgeStates: Map<number, EntityState> = new Map(),
        nodeStates: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes(nodeStates),
        edges: visualEdges(edgeStates),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            expectedWeight: Number(expected.toFixed(10)),
            connectionProbability: Number(connectionProbability.toFixed(10)),
            edgeCount: edges.length,
            ...extra,
        },
    });

    // Line 0: setup.
    yield frame(
        `Read ${vertices.length} vertices and ${edges.length} edges with survival probabilities [${edges.map((e) => e[3]).join(", ")}].`,
        0,
    );
    step += 1;

    const subsets = 1 << edges.length;
    for (let mask = 0; mask < subsets; mask += 1) {
        // Line 1: the subset.
        const present: number[] = [];
        for (let e = 0; e < edges.length; e += 1) {
            if ((mask >> e) & 1) {
                present.push(e);
            }
        }
        const subsetStates = new Map<number, EntityState>();
        for (const e of present) {
            subsetStates.set(e, "active");
        }
        yield frame(
            `Subset ${mask + 1}/${subsets}: edges [${present.join(", ") || "none"}] survive.`,
            1,
            subsetStates,
        );
        step += 1;

        // Line 2: probability.
        let probability = 1;
        for (let e = 0; e < edges.length; e += 1) {
            const p = edges[e]?.[3] ?? 0;
            probability *= (mask >> e) & 1 ? p : 1 - p;
        }
        if (probability === 0) {
            yield frame(`Probability of this subset is 0, so it contributes nothing.`, 2);
            step += 1;
            continue;
        }
        yield frame(
            `P(subset) = ${probability.toFixed(8)} from the product of p or 1−p over all edges.`,
            2,
            subsetStates,
        );
        step += 1;

        // Line 3: Kruskal inside the subset.
        const outcome = kruskal(vertices, edges, present);
        const mstStates = new Map<number, EntityState>();
        for (const e of present) {
            mstStates.set(e, "active");
        }
        for (const e of outcome.chosen) {
            mstStates.set(e, "path");
        }
        const mstNodes = new Map<string, EntityState>();
        if (outcome.connected) {
            for (const e of outcome.chosen) {
                mstNodes.set(edges[e]?.[0] ?? "", "sorted");
                mstNodes.set(edges[e]?.[1] ?? "", "sorted");
            }
        }
        yield frame(
            outcome.connected
                ? `Kruskal on the subset gives MST weight ${outcome.weight} using [${outcome.chosen.join(", ")}].`
                : `Subset is disconnected; its MST weight counts as 0.`,
            3,
            mstStates,
            mstNodes,
            { subsetWeight: outcome.weight },
        );
        step += 1;

        // Line 4: accumulate.
        expected += probability * outcome.weight;
        if (outcome.connected) {
            connectionProbability += probability;
        }
        yield frame(
            `Add ${probability.toFixed(8)} × ${outcome.weight} = ${(probability * outcome.weight).toFixed(8)}; running expectation ${expected.toFixed(8)}.`,
            4,
            mstStates,
            mstNodes,
        );
        step += 1;
    }

    // Line 5: the enumeration is complete.
    yield frame(
        `All ${subsets} subsets processed; probabilities sum to 1 by construction.`,
        5,
    );
    step += 1;

    // Line 6: answer.
    yield frame(
        `Done: expected MST weight ${expected.toFixed(8)}; network stays connected with probability ${connectionProbability.toFixed(8)}.`,
        6,
        new Map(),
        new Map(),
        {
            conditionalExpectedWeight:
                connectionProbability > 0 ? Number((expected / connectionProbability).toFixed(10)) : 0,
        },
    );
}

/** The Stochastic MST module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A random network has many possible edge sets. For each one, Kruskal gives a definite tree weight, and multiplying that weight by the probability of the set and summing gives the exact expectation. The same sum restricted to connected sets is the probability the network survives.",
        invariants: [
            "Subset probabilities are nonnegative and sum to 1.",
            "The running expectation is the weighted sum over processed subsets.",
            "The connection probability never exceeds 1 and is monotone in each p_e.",
        ],
        correctness:
            "The 2^E subsets partition the probability space of independent edge outcomes, so weighting each MST weight by its subset probability is exactly the definition of expectation. Kruskal returns the true minimum weight for each subset. Therefore the accumulated sum is exact, with no sampling error.",
        complexityRationale:
            "There are 2^E subsets. Each costs O(E log E) to sort and near O(E·α(V)) for Kruskal, so the total is exponential in E but tiny for the demo graph. Storage is linear in the graph.",
        uses: [
            "Reliability-aware network design",
            "Expected cost of a communication backbone under link failures",
            "Teaching the difference between a random variable and its expectation",
        ],
        references: [
            "Kruskal, On the shortest spanning subtree of a graph, Proceedings of the AMS (1956)",
            "Ball and Provan, Calculating bounds on reachability and connectedness in stochastic networks, Networks (1983)",
        ],
        workedExample:
            "For a triangle A–B (weight 1), B–C (weight 2), A–C (weight 3), each present with probability 1/2, there are 8 equally likely subsets. With all three edges the MST is 1 + 2 = 3; with AB+BC it is 3, with AB+AC it is 4, and with BC+AC it is 5. The remaining subsets are disconnected and count as 0. The expectation is (3 + 3 + 4 + 5)/8 = 15/8, and the network is connected with probability 4/8 = 1/2.",
    },
    id: "stochastic-mst",
    name: "Stochastic MST (Expected Weight)",
    category: "mst",
    complexity: { time: "O(2^E · E log E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read vertices, weighted edges, and survival probabilities",
        "enumerate every subset S of edges",
        "compute P(S) as the product of p_e or 1−p_e",
        "run Kruskal on S for its MST weight, or 0 if disconnected",
        "add P(S) × MST(S) to the expectation",
        "repeat until all 2^E subsets are processed",
        "done: report the expected weight and the connection probability",
    ],
};

export default module;
