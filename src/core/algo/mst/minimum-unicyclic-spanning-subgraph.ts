/**
 * minimum-unicyclic-spanning-subgraph.ts - Minimum Unicyclic Spanning Subgraph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A unicyclic spanning subgraph is connected, touches every vertex, and has
 * exactly one cycle, so it is a spanning tree plus one extra edge. Every such
 * subgraph can be written as T + e where T is a spanning tree avoiding e. For a
 * fixed e the cheapest choice is the MST of the graph with e deleted, so the
 * exact answer is the minimum over all edges e of MST(G - e) + weight(e). This
 * module tries each edge in turn, rebuilds the MST with Kruskal, and keeps the
 * cheapest closed cycle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E^2 log E) - E Kruskal passes over E sorted edges
 *   Space: O(V + E) for the edge list and union-find
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The forbidden edge is RED (error).
 *   - The spanning tree of the remaining graph is CYAN (path).
 *   - The best extra edge closing the cycle is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Unlike a pseudoforest, the result must be connected with exactly one
 *     cycle, so every vertex is in the same component.
 *   - A bridge can never be the extra edge, because its removal disconnects.
 *   - Ties keep the lowest edge index for reproducibility.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface UnicyclicInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["B", "C", 2],
    ["C", "D", 3],
    ["D", "E", 4],
    ["A", "C", 5],
    ["B", "D", 6],
    ["A", "E", 7],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as UnicyclicInput | null) ?? {};
    const vertices =
        Array.isArray(task.vertices) && task.vertices.length > 0
            ? task.vertices.map(String)
            : [...DEFAULT_VERTICES];
    const edgeList = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));

    const nodes = makeGraphNodes(vertices);
    const edges = edgeList.map(([u, v, w], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle" as EntityState,
        directed: false,
    }));
    const order = edgeList
        .map((_, i) => i)
        .sort((a, b) => (edgeList[a]?.[2] ?? 0) - (edgeList[b]?.[2] ?? 0) || a - b);

    const mstWithout = (
        removed: number,
    ): { weight: number; spanning: boolean; edges: number[] } => {
        const parent = vertices.map((_, i) => i);
        const find = (x: number): number => {
            let root = x;
            while (parent[root] !== root) root = parent[root] as number;
            return root;
        };
        const chosen: number[] = [];
        let weight = 0;
        for (const i of order) {
            if (i === removed) continue;
            const [u, v, w] = edgeList[i] ?? [];
            const a = index.get(u as string);
            const b = index.get(v as string);
            if (a === undefined || b === undefined) continue;
            const ra = find(a);
            const rb = find(b);
            if (ra === rb) continue;
            parent[rb] = ra;
            chosen.push(i);
            weight += w ?? 0;
            if (chosen.length === n - 1) break;
        }
        return { weight, spanning: chosen.length === n - 1, edges: chosen };
    };

    let step = 0;
    let bestWeight = Infinity;
    let bestEdge = -1;
    let bestTree: number[] = [];

    const snap = (
        description: string,
        codeLineNumber: number,
        forbidden: number,
        tree: number[],
        extra: number,
        meta: Record<string, number | boolean | string>,
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const i of tree) states.set(i, "path");
        if (forbidden >= 0) states.set(forbidden, "error");
        if (extra >= 0) states.set(extra, "sorted");
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge, i) => ({ ...edge, state: states.get(i) ?? "idle" })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                bestWeight: bestWeight === Infinity ? -1 : bestWeight,
                bestEdge,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Try every edge as the closing edge of exactly one cycle on ${vertices.length} vertices.`,
        0,
        -1,
        [],
        -1,
        { mstWeight: 0, candidate: 0, spanning: false },
    );

    for (let e = 0; e < edgeList.length; e += 1) {
        const [u, v, w] = edgeList[e] ?? [];
        yield snap(
            `Forbid edge ${e} (${u} to ${v}, weight ${w ?? 0}) and rebuild the spanning tree.`,
            1,
            e,
            [],
            -1,
            { mstWeight: 0, candidate: 0, spanning: false },
        );

        const tree = mstWithout(e);
        if (tree.spanning) {
            const candidate = tree.weight + (w ?? 0);
            yield snap(
                `The rest spans all vertices with weight ${tree.weight}; adding ${u} to ${v} closes one cycle for ${candidate}.`,
                2,
                e,
                tree.edges,
                e,
                { mstWeight: tree.weight, candidate, spanning: true },
            );
            if (candidate < bestWeight) {
                bestWeight = candidate;
                bestEdge = e;
                bestTree = tree.edges;
                yield snap(
                    `New best unicyclic spanning subgraph: ${bestWeight} using cycle edge ${e}.`,
                    3,
                    e,
                    tree.edges,
                    e,
                    { mstWeight: tree.weight, candidate, spanning: true },
                );
            }
        } else {
            yield snap(
                `Without edge ${e} the graph cannot span every vertex; this edge is a bridge and cannot close the cycle.`,
                2,
                e,
                tree.edges,
                -1,
                { mstWeight: tree.weight, candidate: 0, spanning: false },
            );
        }
    }

    yield snap(
        bestEdge >= 0
            ? `Done: minimum unicyclic spanning subgraph weighs ${bestWeight}; cycle edge ${bestEdge} with tree edges ${bestTree.join(", ")}.`
            : "Done: no unicyclic spanning subgraph exists.",
        4,
        -1,
        bestTree,
        bestEdge,
        {
            mstWeight: bestWeight === Infinity ? 0 : bestWeight - (edgeList[bestEdge]?.[2] ?? 0),
            candidate: bestWeight === Infinity ? 0 : bestWeight,
            spanning: bestEdge >= 0,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A connected graph with as many edges as vertices and exactly one cycle is a tree plus a single extra edge. Fix that extra edge e: the remaining edges must form a spanning tree that avoids e, and the cheapest such tree is the MST of the graph without e. Trying every e and adding its weight back covers every unicyclic spanning subgraph, and the cheapest candidate is optimal.",
        invariants: [
            "Each candidate consists of a spanning tree plus one distinct extra edge.",
            "The candidate weight is the tree weight plus the extra edge weight.",
            "The best weight never increases as edges are tried.",
        ],
        correctness:
            "Every unicyclic spanning subgraph U has a unique cycle; pick any edge e on it and U - e is a spanning tree of G - e. Conversely, if T is a spanning tree of G - e, then T + e is connected, spans all vertices, and has exactly one cycle. Therefore the feasible sets are exactly the pairs (e, T) with T a spanning tree avoiding e, and minimizing w(T) + w(e) for each e by taking T as the MST of G - e is optimal for that e. The minimum over e is the global optimum.",
        complexityRationale:
            "There are E choices of the extra edge and each rebuild runs Kruskal on E sorted edges with near-constant union-find operations, so the total is O(E^2 log E). The sorted order, the edge list, and one union-find array use O(V + E) space.",
        uses: [
            "Designing a network with exactly one redundant link",
            "Teaching how a constrained subgraph problem reduces to repeated MST",
            "Comparing unicyclic, pseudoforest, and two-connected designs",
        ],
        references: [
            "Kruskal, On the Shortest Spanning Subtree of a Graph, Proceedings of the AMS (1956)",
            "Korte and Vygen, Combinatorial Optimization: Theory and Algorithms (2018)",
            "Matula, A Natural Rooted Tree Enumeration by Prime Factorization, SIAM Review (1968)",
        ],
        workedExample:
            "On the sample graph the MST weighs 10 (A-B, B-C, C-D, D-E). Forbidding A-B still gives a spanning tree of weight 14, and adding A-B back gives 15. Forbidding C-D gives a tree of weight 13 and a candidate of 16. The smallest candidate is 15, attained with cycle edge A-B and also with A-C.",
    },
    id: "minimum-unicyclic-spanning-subgraph",
    name: "Minimum Unicyclic Spanning Subgraph",
    category: "mst",
    complexity: { time: "O(E^2 log E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the best unicyclic weight to infinity",
        "for each edge e: forbid e and compute an MST of the rest",
        "if the rest spans every vertex, add e back to close exactly one cycle",
        "keep the candidate with the smallest total weight",
        "done: report the best unicyclic spanning subgraph",
    ],
};

export default module;
