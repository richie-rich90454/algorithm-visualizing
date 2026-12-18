/**
 * tarjan-bridges.ts – Tarjan's Bridge Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bridge (cut-edge) in an undirected graph is an edge whose removal splits
 * the graph into more connected components. Tarjan's bridge algorithm uses a
 * single DFS and the classic `lowlink` idea: an edge (v → w) is a bridge iff
 * no path from w back to v or an ancestor of v exists through w's subtree,
 * i.e. `lowlink[w] > index[v]`.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) – one DFS, treating each edge once
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being examined is YELLOW (comparing).
 *   - A discovered bridge is highlighted RED (swapped).
 *   - Finished DFS subtrees are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Bridges mark the fragile connections in a network (single points of
 *     failure).
 *   - The same `index`/`lowlink` machinery extends to articulation points.
 *   - Requires careful handling of the parent edge so it is not treated as a
 *     back edge.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

/**
 * The Tarjan Bridges generator.
 *
 * @param input The undirected graph as an adjacency list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    // The graph is undirected, so each edge appears in both directions.
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C", "D"],
        C: ["A", "B"],
        D: ["B", "E"],
        E: ["D"],
    };

    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const edgeById = new Map(edges.map((e) => [e.id, e]));

    let step = 0;
    let nextIndex = 0;
    const index = new Map<string, number>();
    const lowlink = new Map<string, number>();
    const bridges: Array<[string, string]> = [];

    // Frame 0: the untouched graph.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description:
            "Tarjan's bridge detection – finding edges whose removal disconnects the graph.",
        codeLineNumber: 0,
        layout: "graph",
        meta: { bridges: 0 },
    };
    step += 1;

    const buildFrame = (message: string, line = 2): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: { bridges: bridges.length },
    });

    /**
     * Recursive DFS that detects bridges.
     *
     * @param v The vertex being explored.
     * @param parent The vertex we came from, or null at the root.
     */
    function* dfs(v: string, parent: string | null): Generator<VisualFrame, void, unknown> {
        index.set(v, nextIndex);
        lowlink.set(v, nextIndex);
        nextIndex += 1;

        const node = nodeById.get(`node-${v}`);
        if (node) {
            node.state = "comparing";
        }
        yield buildFrame(`Visiting ${v} (index ${index.get(v)}).`, 1);
        step += 1;

        for (const edge of edges) {
            edge.state = "idle";
        }
        let usedParentEdge = false;
        for (const neighbor of adjacency[v] ?? []) {
            // Skip only the tree edge back to the parent; a parallel edge is a back edge.
            if (neighbor === parent && !usedParentEdge) {
                usedParentEdge = true;
                continue;
            }

            const edge = edgeById.get(`edge-${v}-${neighbor}`);

            if (index.get(neighbor) === undefined) {
                // Tree edge: recurse and pull the child's lowlink upward.
                yield buildFrame(`Descending into ${neighbor}.`, 1);
                step += 1;
                yield* dfs(neighbor, v);
                lowlink.set(v, Math.min(lowlink.get(v) ?? 0, lowlink.get(neighbor) ?? 0));

                // Bridge test: no back path from the child's subtree.
                if ((lowlink.get(neighbor) ?? 0) > (index.get(v) ?? 0)) {
                    bridges.push([v, neighbor]);
                    if (edge) {
                        edge.state = "swapped";
                    }
                    yield buildFrame(`BRIDGE: edge ${v}–${neighbor} disconnects the graph.`, 3);
                    step += 1;
                }
            } else {
                // Back edge to an ancestor: raise the lowlink.
                lowlink.set(v, Math.min(lowlink.get(v) ?? 0, index.get(neighbor) ?? 0));
                if (edge) {
                    edge.state = "active";
                }
                yield buildFrame(`Back edge from ${v} to ancestor ${neighbor}.`, 2);
                step += 1;
            }
        }

        if (node) {
            node.state = "visited";
        }
        yield buildFrame(`Finished subtree of ${v}.`, 4);
        step += 1;
    }

    // The graph may be disconnected – run DFS from each unvisited vertex.
    for (const v of vertices) {
        if (index.get(v) === undefined) {
            yield* dfs(v, null);
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description:
            bridges.length === 0
                ? "No bridges – the graph is edge-biconnected."
                : `Found ${bridges.length} bridge(s): ${bridges.map(([a, b]) => `${a}–${b}`).join(", ")}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { bridges: bridges.length },
    };
}

/** The Tarjan Bridges module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A bridge is an edge whose removal disconnects the graph. Tarjan's DFS stamps discovery times and lowlinks; a tree edge from v to child w is a bridge exactly when w's subtree cannot reach v or any ancestor of v, expressed as low[w] greater than disc[v].",
        invariants: [
            "low[w] is the smallest discovery time reachable from w's subtree by a back edge.",
            "Parent edges are skipped so undirected back edges are handled once.",
            "An edge is a bridge if and only if no back edge spans it.",
        ],
        correctness:
            "If low[w] exceeds disc[v], no path from w's subtree reaches v or above without the tree edge, so deleting it separates the subtree, making it a bridge. If low[w] is at most disc[v], a back edge provides an alternate route, so the edge is not a bridge. The condition is therefore exact.",
        complexityRationale:
            "A single DFS costs O(V + E) and the discovery, lowlink, and parent arrays use O(V) space.",
        uses: [
            "Identifying vulnerable single points of failure in networks",
            "Decomposing graphs into 2-edge-connected components",
            "A standard exercise in DFS lowlink reasoning",
        ],
        references: [
            "Tarjan, Depth-First Search and Linear Graph Algorithms (1972)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, depth-first search",
        ],
        workedExample:
            "The graph has triangle A-B-C and a tail D-E attached at D through B. DFS gives low[E] equal to disc[E] with no back edge to D, so edge D-E satisfies low[E] greater than disc[D] and is a bridge. Edges inside the triangle have lowlinks reaching ancestors and are not bridges.",
    },
    id: "tarjan-bridges",
    name: "Tarjan Bridges",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V)" },
    // Edge D–E is the sole bridge in this undirected graph.
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C", "D"],
            C: ["A", "B"],
            D: ["B", "E"],
            E: ["D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up discovery index and lowlink for every vertex",
        "visit v and descend each tree edge, skipping the parent",
        "back edge to an ancestor: raise lowlink[v]",
        "lowlink[child] > index[v]: the edge down is a bridge",
        "finish each subtree and repeat from every unvisited vertex",
        "done: every bridge such as D–E",
    ],
};

export default module;
