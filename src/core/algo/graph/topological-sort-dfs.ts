/**
 * topological-sort-dfs.ts – Topological Sort (DFS-based)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The recursive route to a topological ordering. Perform a depth-first search
 * over every vertex; when a vertex has finished exploring all of its
 * successors, prepend it to the output list. Because a vertex is prepended
 * only *after* its descendants, every edge ends up pointing from a vertex that
 * appears earlier in the final list to one that appears later. A back edge
 * encountered during the DFS reveals a cycle, which makes topological ordering
 * impossible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V) for the recursion stack and visited set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex currently being explored is YELLOW (comparing).
 *   - Finished vertices are GREEN (sorted) in output order.
 *   - The DFS tree edges are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The ordering is the reverse of a DFS finish-time order.
 *   - Complements Kahn's algorithm; both are O(V + E) on a DAG.
 *   - Cycle detection is a natural by-product of the DFS coloring.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

/**
 * The DFS-based Topological Sort generator.
 *
 * @param input The graph as an adjacency list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["D"],
        C: ["D"],
        D: ["E"],
        E: [],
    };

    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    // 0 = unvisited, 1 = in-progress (on the recursion stack), 2 = finished.
    const state = new Map<string, number>();
    for (const v of vertices) {
        state.set(v, 0);
    }

    const order: string[] = [];
    let step = 0;
    let hasCycle = false;

    // Frame 0: the untouched graph.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: "Computing topological order with a DFS.",
        codeLineNumber: 0,
        layout: "graph",
        meta: { outputSize: order.length, hasCycle },
    };
    step += 1;

    const buildFrame = (message: string, line = 2): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: { outputSize: order.length },
    });

    /**
     * Recursive DFS. Marks the vertex in-progress, explores every successor,
     * then marks it finished and prepends it to the topological order.
     */
    function* dfs(v: string): Generator<VisualFrame, void, unknown> {
        // Gray the vertex: it is now on the recursion stack.
        state.set(v, 1);
        const node = nodeById.get(`node-${v}`);
        if (node) {
            node.state = "comparing";
        }
        yield buildFrame(`Exploring ${v}.`, 1);
        step += 1;

        for (const edge of edges) {
            edge.state = "idle";
        }
        for (const neighbor of adjacency[v] ?? []) {
            const neighborState = state.get(neighbor);
            if (neighborState === 1) {
                // A back edge to an in-progress vertex means a cycle.
                hasCycle = true;
                const edge = edges.find(
                    (e) => e.sourceId === `node-${v}` && e.targetId === `node-${neighbor}`,
                );
                if (edge) {
                    edge.state = "highlight";
                }
                yield buildFrame(`Back edge to ${neighbor} – cycle detected!`, 2);
                step += 1;
                continue;
            }
            if (neighborState === 0) {
                // Highlight the edge into the unvisited successor.
                const edge = edges.find(
                    (e) => e.sourceId === `node-${v}` && e.targetId === `node-${neighbor}`,
                );
                if (edge) {
                    edge.state = "active";
                }
                yield buildFrame(`Descending into ${neighbor}.`, 2);
                step += 1;
                yield* dfs(neighbor);
            }
        }

        // Finished: prepend to the order so ancestors come before descendants.
        state.set(v, 2);
        order.unshift(v);
        if (node) {
            node.state = "sorted";
        }
        yield buildFrame(`${v} finished – prepended to the order.`, 3);
        step += 1;
    }

    // Run the DFS from every unvisited vertex (the graph may be disconnected).
    for (const v of vertices) {
        if (state.get(v) === 0) {
            yield* dfs(v);
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: hasCycle
            ? "Cycle detected – no topological order exists."
            : `Topological order: ${order.join(" → ")}.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { outputSize: order.length, hasCycle },
    };
}

/** The Topological Sort (DFS) module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A topological order lists vertices so every directed edge points forward. The DFS approach runs depth-first search and prepends each vertex to the output only after all its successors are finished. That guarantees successors appear later, and encountering a gray vertex during the search reveals a cycle, making ordering impossible.",
        invariants: [
            "A vertex is added to the output only after its entire subtree finishes.",
            "Prepending finished vertices makes every edge point from earlier to later.",
            "A back edge to a gray vertex certifies a directed cycle.",
        ],
        correctness:
            "If there were an edge u to v with u appearing after v in the output, u would have finished before v, which cannot happen because DFS finishes u only after exploring v. Therefore every edge is forward. Conversely a back edge means a cycle exists and no topological order can satisfy all edges.",
        complexityRationale:
            "One DFS touches each vertex and edge once, O(V + E) time, with O(V) space for colors, recursion, and the output list.",
        uses: [
            "Ordering tasks with prerequisite constraints",
            "Build systems and course scheduling",
            "A first pass in shortest-path algorithms on DAGs",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, topological sort",
            "Tarjan, Depth-First Search and Linear Graph Algorithms (1972)",
        ],
        workedExample:
            "For graph A to B and C, both to D, and D to E, DFS starting at A explores to E and finishes E first, then D, then B, then C, then A. Prepending each finish gives A, B, C, D, E (up to sibling order), with all edges pointing forward.",
    },
    id: "topological-sort-dfs",
    name: "Topological Sort (DFS)",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V)" },
    // Same prerequisite structure as Kahn's version for a direct comparison.
    defaultInput: {
        graph: { A: ["B", "C"], B: ["D"], C: ["D"], D: ["E"], E: [] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "color every vertex white (unvisited)",
        "gray v and explore each successor",
        "successor gray: back edge and a cycle; white: descend into it",
        "finish v: blacken it and prepend it to the order",
        "repeat from every white vertex; done: topological order, or a cycle verdict",
    ],
};

export default module;
