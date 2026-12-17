/**
 * block-graph-recognition.ts – Block Graph Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A block graph is a graph in which every biconnected component (block) is a
 * complete graph. Equivalently it is a chordal graph with no induced diamond.
 * This module runs Tarjan's edge-stack DFS: every time low[v] reaches the
 * discovery time of u, the edges on top of the stack form one block. Each
 * popped block is then tested for being a clique by counting its distinct
 * vertices and edges. The graph is a block graph exactly when no block fails.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) – one DFS plus one clique test per block
 *   Space: O(V + E) for the edge stack and recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A vertex being discovered is YELLOW (comparing).
 *   - Edges pushed on the stack are BLUE (active).
 *   - Vertices of a clique block are GREEN (sorted); a non-clique block turns
 *     RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Trees are block graphs: every block is a bridge, a K2.
 *   - The diamond K4 minus an edge is the smallest non-block graph.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C", "F"],
    B: ["A", "C"],
    C: ["A", "B", "D", "E"],
    D: ["C", "E"],
    E: ["C", "D"],
    F: ["A"],
};

function normalize(input: unknown): Adjacency {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((node) => [node.id, node]));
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

    const markEdge = (a: string, b: string, state: VisualFrame["edges"][number]["state"]): void => {
        for (const edge of edges) {
            if (
                (edge.sourceId === `node-${a}` && edge.targetId === `node-${b}`) ||
                (edge.sourceId === `node-${b}` && edge.targetId === `node-${a}`)
            ) {
                edge.state = state;
            }
        }
    };

    if (labels.length === 0) {
        yield snap("Empty graph – trivially a block graph.", 5, { blockGraph: true, blocks: 0 });
        return;
    }

    const disc = new Map<string, number>();
    const low = new Map<string, number>();
    const stack: Array<[string, string]> = [];
    let time = 0;
    let blocks = 0;
    let badBlocks = 0;

    function* dfs(u: string, parent: string | null): Generator<VisualFrame, void, unknown> {
        disc.set(u, time);
        low.set(u, time);
        time += 1;
        const node = byId.get(`node-${u}`);
        if (node) node.state = "comparing";
        yield snap(`Discover ${u} at time ${disc.get(u)}.`, 0, { vertex: u });
        step += 1;

        for (const v of adjacency[u]) {
            if (v === parent) continue;
            if (!disc.has(v)) {
                stack.push([u, v]);
                markEdge(u, v, "active");
                yield snap(`Tree edge ${u}–${v}: push it on the edge stack.`, 1, {
                    edge: `${u}-${v}`,
                });
                step += 1;
                yield* dfs(v, u);
                low.set(u, Math.min(low.get(u) as number, low.get(v) as number));
                if ((low.get(v) as number) >= (disc.get(u) as number)) {
                    const block: Array<[string, string]> = [];
                    while (stack.length > 0) {
                        const edge = stack.pop() as [string, string];
                        block.push(edge);
                        if (edge[0] === u && edge[1] === v) break;
                    }
                    blocks += 1;
                    yield snap(
                        `low[${v}] = ${low.get(v)} ≥ disc[${u}] = ${disc.get(u)}: pop block ${blocks} with ${block.length} edge(s).`,
                        2,
                        { block: blocks, edges: block.length },
                    );
                    step += 1;

                    const vertices = new Set<string>();
                    for (const [a, b] of block) {
                        vertices.add(a);
                        vertices.add(b);
                    }
                    for (const w of vertices) {
                        const wNode = byId.get(`node-${w}`);
                        if (wNode) wNode.state = "comparing";
                    }
                    yield snap(`Block ${blocks} spans {${[...vertices].sort().join(",")}}.`, 3, {
                        block: blocks,
                        vertices: vertices.size,
                    });
                    step += 1;

                    const needed = (vertices.size * (vertices.size - 1)) / 2;
                    const isClique = block.length === needed;
                    if (!isClique) badBlocks += 1;
                    for (const w of vertices) {
                        const wNode = byId.get(`node-${w}`);
                        if (wNode) wNode.state = isClique ? "sorted" : "error";
                    }
                    for (const [a, b] of block) markEdge(a, b, isClique ? "sorted" : "swapped");
                    yield snap(
                        `Block ${blocks} has ${block.length} edge(s), needs ${needed}: ${isClique ? "a clique" : "not a clique"}.`,
                        4,
                        { block: blocks, clique: isClique },
                    );
                    step += 1;
                }
            } else if ((disc.get(v) as number) < (disc.get(u) as number)) {
                stack.push([u, v]);
                markEdge(u, v, "active");
                low.set(u, Math.min(low.get(u) as number, disc.get(v) as number));
                yield snap(`Back edge ${u}–${v}: push it and lower low[${u}].`, 1, {
                    edge: `${u}-${v}`,
                });
                step += 1;
            }
        }
    }

    yield snap("Block graph test: DFS with discovery times and an edge stack.", 0, {});
    step += 1;
    for (const label of labels) {
        if (!disc.has(label)) yield* dfs(label, null);
    }

    if (badBlocks === 0) {
        for (const node of nodes) node.state = "sorted";
        yield snap(`All ${blocks} block(s) are cliques: the graph is a block graph.`, 5, {
            blockGraph: true,
            blocks,
        });
        return;
    }

    yield snap(`${badBlocks} block(s) are not cliques: the graph is not a block graph.`, 5, {
        blockGraph: false,
        blocks,
    });
}

const module: AlgorithmModule = {
    id: "block-graph-recognition",
    name: "Block Graph Recognition",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "run a DFS recording discovery times and low-link values",
        "push every tree edge and back edge onto an edge stack",
        "when low[v] ≥ disc[u], pop one block off the stack",
        "collect the vertices of that block",
        "check that the block is a clique: every pair adjacent",
        "done: block graph iff every popped block is a clique",
    ],
    education: {
        intuition:
            "Biconnected components are the pieces between cut vertices. A block graph insists that each piece is as tightly connected as possible, a clique, which means any two vertices in the same block are adjacent. The edge stack of Tarjan's DFS hands us each block exactly once, so testing each block for being complete decides the class.",
        invariants: [
            "Every edge is pushed on the stack exactly once.",
            "When a block is popped, its edges are precisely the ones on top of the stack down to the triggering tree edge.",
            "The popped blocks partition the edge set of the graph.",
        ],
        correctness:
            "Tarjan's algorithm is the standard proof that each pop yields one biconnected component: low[v] ≥ disc[u] marks u as an articulation separating v's subtree, and the stacked edges between them form exactly one maximal 2-connected edge set. A block with k vertices is a clique iff it has k(k-1)/2 edges, which is the check performed. Since the blocks partition the edges, the graph is a block graph iff all of them pass.",
        complexityRationale:
            "The DFS visits each vertex and edge a constant number of times. Each edge is pushed and popped once, and testing a block of s vertices costs O(s) after collecting its endpoints, summing to O(V + E). Space is O(V + E) for the edge stack, the discovery and low arrays, and the recursion.",
        uses: [
            "Modeling networks whose cyclic parts are cliques",
            "Recognizing Husimi trees in statistical mechanics",
            "Testing chordality assumptions in intersection graphs",
        ],
        references: [
            "Tarjan, Depth-first search and linear graph algorithms (1972)",
            "Harary, Graph Theory, on block graphs",
            "Diestel, Graph Theory, on biconnected components",
        ],
        workedExample:
            "On two triangles sharing vertex C, the DFS pops the first triangle as a block of 3 edges over 3 vertices (3 = 3·2/2, a clique), then the second likewise, and finally the bridge to a pendant vertex as a block of 1 edge over 2 vertices. Every block passes, so the graph is a block graph. On the diamond the single block has 4 vertices and 5 edges but needs 6, so it fails.",
    },
};

export default module;
