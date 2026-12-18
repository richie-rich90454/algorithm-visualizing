/**
 * graph-edit-distance.ts – Graph Edit Distance (Exact)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The graph edit distance between two graphs is the cheapest sequence of
 * vertex and edge insertions and deletions that turns one into the other.
 * With unit costs it reduces to choosing an injective partial mapping between
 * the vertex sets: unmatched vertices are deleted or inserted, and an edge is
 * deleted or inserted unless both of its endpoints are mapped onto an edge of
 * the other graph.
 *
 * This module enumerates every injective partial mapping for small graphs and
 * keeps the one with minimum cost.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P(V1, V2) * (V1 + V2 + E1 + E2)) over partial injective mappings
 *   Space: O(V1 + V2 + E1 + E2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Source vertices are drawn with an S prefix and target vertices with T.
 *   - Mapped vertices are highlighted; matched edges are green.
 *   - The final frame shows the cheapest mapping and its edit cost.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const MAX_VERTICES = 6;

type Adjacency = Record<string, string[]>;

function normalizeGraph(graph: Adjacency): {
    vertices: string[];
    adjacency: Map<string, Set<string>>;
} {
    const adjacency = new Map<string, Set<string>>();
    const ensure = (v: string): Set<string> => {
        let set = adjacency.get(v);
        if (!set) {
            set = new Set<string>();
            adjacency.set(v, set);
        }
        return set;
    };
    for (const [u, neighbors] of Object.entries(graph)) {
        ensure(u);
        for (const v of neighbors) {
            if (u === v) continue;
            ensure(u).add(v);
            ensure(v).add(u);
        }
    }
    return { vertices: [...adjacency.keys()].sort(), adjacency };
}

function undirectedEdges(
    vertices: string[],
    adjacency: Map<string, Set<string>>,
): Array<[string, string]> {
    const edges: Array<[string, string]> = [];
    for (const u of vertices) {
        for (const v of adjacency.get(u) ?? []) {
            if (u < v) edges.push([u, v]);
        }
    }
    return edges.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
}

const pairKey = (u: string, v: string): string => (u < v ? `${u}|${v}` : `${v}|${u}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { source?: Adjacency; target?: Adjacency } | null) ?? {};
    const sourceInput: Adjacency = task.source ?? { A: ["B"], B: ["A", "C"], C: ["B"] };
    const targetInput: Adjacency = task.target ?? {
        X: ["Y", "Z"],
        Y: ["X", "Z"],
        Z: ["X", "Y"],
    };
    const source = normalizeGraph(sourceInput);
    const target = normalizeGraph(targetInput);
    const sourceEdges = undirectedEdges(source.vertices, source.adjacency);
    const targetEdges = undirectedEdges(target.vertices, target.adjacency);
    const sourceEdgeSet = new Set(sourceEdges.map(([u, v]) => pairKey(u, v)));
    const targetEdgeSet = new Set(targetEdges.map(([u, v]) => pairKey(u, v)));

    const nodes = makeGraphNodes([
        ...source.vertices.map((v) => `S.${v}`),
        ...target.vertices.map((v) => `T.${v}`),
    ]);
    const edges: VisualEdge[] = [];
    for (const [u, v] of sourceEdges) {
        edges.push({
            id: `edge-S.${u}-S.${v}`,
            sourceId: `node-S.${u}`,
            targetId: `node-S.${v}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }
    for (const [u, v] of targetEdges) {
        edges.push({
            id: `edge-T.${u}-T.${v}`,
            sourceId: `node-T.${u}`,
            targetId: `node-T.${v}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }

    const mapping = new Map<string, string>();
    const usedTargets = new Set<string>();
    let best =
        source.vertices.length + target.vertices.length + sourceEdges.length + targetEdges.length;
    let bestMapping = new Map<string, string>();
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n, metadata: { ...n.metadata } })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    if (source.vertices.length > MAX_VERTICES || target.vertices.length > MAX_VERTICES) {
        yield snap(
            `Graphs have ${source.vertices.length} and ${target.vertices.length} vertices; exact edit distance is capped at ${MAX_VERTICES} per graph.`,
            0,
            { bestCost: "undecided", capped: true },
        );
        return;
    }

    const paint = (current: Map<string, string>): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
        const reverse = new Map([...current].map(([u, v]) => [v, u]));
        for (const [u, v] of current) {
            const sourceNode = nodes.find((n) => n.id === `node-S.${u}`);
            const targetNode = nodes.find((n) => n.id === `node-T.${v}`);
            if (sourceNode) sourceNode.state = "path";
            if (targetNode) targetNode.state = "path";
        }
        for (const u of source.vertices) {
            if (!current.has(u)) {
                const node = nodes.find((n) => n.id === `node-S.${u}`);
                if (node) node.state = "comparing";
            }
        }
        for (const v of target.vertices) {
            if (!reverse.has(v)) {
                const node = nodes.find((n) => n.id === `node-T.${v}`);
                if (node) node.state = "visited";
            }
        }
        for (const [u, v] of sourceEdges) {
            const tu = current.get(u);
            const tv = current.get(v);
            const edge = edges.find((e) => e.id === `edge-S.${u}-S.${v}`);
            if (!edge) continue;
            if (tu !== undefined && tv !== undefined && targetEdgeSet.has(pairKey(tu, tv))) {
                edge.state = "sorted";
                const mate = edges.find((e) => e.id === `edge-T.${tu}-T.${tv}`);
                if (mate) mate.state = "sorted";
            } else if (tu !== undefined || tv !== undefined) {
                edge.state = "active";
            }
        }
        for (const [x, y] of targetEdges) {
            const u = reverse.get(x);
            const v = reverse.get(y);
            const edge = edges.find((e) => e.id === `edge-T.${x}-T.${y}`);
            if (!edge) continue;
            if (u !== undefined && v !== undefined && sourceEdgeSet.has(pairKey(u, v))) {
                edge.state = "sorted";
            } else if (u !== undefined || v !== undefined) {
                edge.state = "active";
            }
        }
    };

    const mappingLabel = (current: Map<string, string>): string[] =>
        [...current.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([u, v]) => `${u}->${v}`);

    const costs = (
        current: Map<string, string>,
    ): { vertexCost: number; edgeCost: number; total: number } => {
        const matched = current.size;
        const vertexCost = source.vertices.length - matched + (target.vertices.length - matched);
        const reverse = new Map([...current].map(([u, v]) => [v, u]));
        let edgeCost = 0;
        for (const [u, v] of sourceEdges) {
            const tu = current.get(u);
            const tv = current.get(v);
            if (tu !== undefined && tv !== undefined && targetEdgeSet.has(pairKey(tu, tv)))
                continue;
            edgeCost += 1;
        }
        for (const [x, y] of targetEdges) {
            const u = reverse.get(x);
            const v = reverse.get(y);
            if (u !== undefined && v !== undefined && sourceEdgeSet.has(pairKey(u, v))) continue;
            edgeCost += 1;
        }
        return { vertexCost, edgeCost, total: vertexCost + edgeCost };
    };

    yield snap(
        "Graph edit distance enumerates vertex mappings to minimize insertions plus deletions.",
        0,
        {
            bestCost: best,
        },
    );
    step += 1;

    yield snap("Enumerate every injective partial mapping from source to target vertices.", 1, {
        sourceVertices: source.vertices.length,
        targetVertices: target.vertices.length,
    });
    step += 1;

    function* enumerate(index: number): Generator<VisualFrame, void, unknown> {
        if (index === source.vertices.length) {
            const { vertexCost, edgeCost, total } = costs(mapping);
            paint(mapping);
            yield snap(
                `Vertex edits for [${mappingLabel(mapping).join(", ")}]: ${vertexCost}.`,
                2,
                {
                    mapping: mappingLabel(mapping),
                    vertexCost,
                    bestCost: best,
                },
            );
            step += 1;
            yield snap(`Edge edits for the same mapping: ${edgeCost}.`, 3, {
                mapping: mappingLabel(mapping),
                edgeCost,
                bestCost: best,
            });
            step += 1;
            yield snap(`Total edit cost: ${total}.`, 4, {
                mapping: mappingLabel(mapping),
                cost: total,
                bestCost: best,
            });
            step += 1;
            if (total < best) {
                best = total;
                bestMapping = new Map(mapping);
                yield snap(`New best edit script cost ${best}.`, 5, {
                    mapping: mappingLabel(bestMapping),
                    bestCost: best,
                });
                step += 1;
            }
            return;
        }

        const u = source.vertices[index] as string;
        yield* enumerate(index + 1);
        for (const v of target.vertices) {
            if (usedTargets.has(v)) continue;
            mapping.set(u, v);
            usedTargets.add(v);
            yield* enumerate(index + 1);
            usedTargets.delete(v);
            mapping.delete(u);
        }
    }

    yield* enumerate(0);

    yield snap("Every partial injective mapping has been evaluated.", 6, { bestCost: best });
    step += 1;

    paint(bestMapping);
    for (const [u, v] of bestMapping) {
        const sourceNode = nodes.find((n) => n.id === `node-S.${u}`);
        const targetNode = nodes.find((n) => n.id === `node-T.${v}`);
        if (sourceNode) sourceNode.state = "sorted";
        if (targetNode) targetNode.state = "sorted";
    }
    yield snap(
        `Done: minimum graph edit distance is ${best} using [${mappingLabel(bestMapping).join(", ")}].`,
        7,
        { bestCost: best, bestMapping: mappingLabel(bestMapping) },
    );
}

const module: AlgorithmModule = {
    id: "graph-edit-distance",
    name: "Graph Edit Distance",
    category: "graph",
    complexity: { time: "O(P(V1, V2) * (V + E))", space: "O(V + E)" },
    defaultInput: {
        source: { A: ["B"], B: ["A", "C"], C: ["B"] },
        target: { X: ["Y", "Z"], Y: ["X", "Z"], Z: ["X", "Y"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best <- delete all of G1 and insert all of G2",
        "enumerate every injective partial mapping M from V1 to V2",
        "  vertexCost <- unmatched vertices of G1 plus unmatched vertices of G2",
        "  edgeCost <- edges of G1 not mapped onto an edge of G2 plus the symmetric case",
        "  cost <- vertexCost + edgeCost",
        "  if cost < best: best <- cost; bestMap <- M",
        "end enumeration",
        "done: report best edit cost and its mapping",
    ],
    education: {
        intuition:
            "Editing one graph into another means deciding which vertices correspond. Once a correspondence is fixed, every unmatched vertex must be inserted or deleted, and every edge is free only when both endpoints correspond to an edge on the other side. Trying all correspondences and taking the cheapest is exact for small graphs.",
        invariants: [
            "The mapping is injective: each target vertex is used at most once.",
            "The cost never decreases when a mapping is extended by a mismatched pair.",
            "The stored best cost is the minimum over all complete mappings examined so far.",
        ],
        correctness:
            "Any edit script induces an injective partial mapping between the vertices that survive, and its cost is at least the cost this formula assigns to that mapping. Conversely, a mapping plus the implied insertions and deletions realizes that cost as an edit script. Minimizing over all mappings therefore yields the exact graph edit distance for unit costs.",
        complexityRationale:
            "The number of injective partial mappings is the sum over k of C(V1, k) P(V2, k), which is O(P(V1, V2)). Each complete mapping is scored in O(V + E) time, and storing the graphs and the current mapping takes O(V + E) space.",
        uses: [
            "Comparing molecular graphs in chemistry",
            "Pattern recognition when labeled graphs must be matched",
            "Error analysis for graph databases and program dependence graphs",
        ],
        references: [
            "Sanfeliu and Fu, A distance measure between attributed relational graphs for pattern recognition, IEEE Transactions on Systems, Man, and Cybernetics, 1983",
            "Riesen, Neuhaus, and Bunke, Bipartite graph matching for computing the edit distance of graphs, GbRPR, 2007",
            "Abu-Aisheh, Raveaux, and Ramel, An exact graph edit distance algorithm for solving pattern recognition problems, ICPRAM, 2015",
        ],
        workedExample:
            "Editing a three-vertex path A-B-C into a triangle X-Y-Z: map A to X, B to Y, C to Z. No vertex edits are needed, both path edges become triangle edges, and the single missing triangle edge is inserted, for a total cost of 1.",
    },
};

export default module;
