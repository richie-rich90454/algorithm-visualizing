/**
 * dfs-iterative.ts – Depth-First Search (Iterative)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The iterative twin of recursive DFS. Instead of relying on the call stack,
 * it manages an explicit stack of vertices to visit. On each step it pops the
 * top vertex, marks it visited, and pushes its unvisited neighbors. Because
 * the traversal order depends on the stack, an iterative DFS is a great
 * lesson in *explicit vs implicit* state: the recursion's hidden stack is made
 * visible and controllable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V) for the explicit stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node at the top of the stack (being processed) is YELLOW (comparing).
 *   - Nodes waiting in the stack are ORANGE (visited).
 *   - The edge taken to reach a node is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Produces a valid DFS order, though not necessarily the *same* order as
 *     the recursive version (stack discipline differs from call-stack order).
 *   - Avoids stack-overflow risk on very deep graphs.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

/**
 * The iterative DFS generator.
 *
 * @param input The graph as an adjacency list plus a start vertex.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; start?: string } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "D"],
        C: ["A", "E"],
        D: ["B", "E"],
        E: ["C", "D"],
    };
    const start = task.start ?? "A";

    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const visited = new Set<string>();

    let step = 0;
    let visits = 0;

    // Frame 0: the untouched graph.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Starting iterative depth-first search from ${start}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { visits },
    };
    step += 1;

    // The explicit stack: vertices discovered but not yet fully explored.
    const stack: string[] = [start];

    while (stack.length > 0) {
        // Pop the most recently discovered vertex (LIFO discipline).
        const current = stack.pop();
        if (!current || visited.has(current)) {
            continue;
        }

        visited.add(current);
        visits += 1;

        const currentNode = nodeById.get(`node-${current}`);
        if (currentNode) {
            currentNode.state = "comparing";
        }

        const buildFrame = (message: string, line: number): VisualFrame => ({
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: { visits, stackSize: stack.length },
        });

        yield buildFrame(`Popping ${current} off the stack and visiting it.`, 1);
        step += 1;

        // Reset all edge states to idle before marking new active edges.
        for (const edge of edges) {
            edge.state = "idle";
        }

        // Push unvisited neighbors so they are explored next. Reversed so the
        // first neighbor is popped first (mimics recursive order).
        const neighbors = adjacency[current] ?? [];
        for (let i = neighbors.length - 1; i >= 0; i -= 1) {
            const neighbor = neighbors[i];
            if (!neighbor || visited.has(neighbor)) {
                continue;
            }
            stack.push(neighbor);

            // Light up the edge that will lead us to this neighbor.
            const edge = edges.find(
                (e) => e.sourceId === `node-${current}` && e.targetId === `node-${neighbor}`,
            );
            if (edge) {
                edge.state = "active";
            }
        }

        // Mark the current node fully visited (exploration continues elsewhere).
        const doneNode = nodeById.get(`node-${current}`);
        if (doneNode) {
            doneNode.state = "visited";
        }

        yield buildFrame(
            `Pushed unvisited neighbors of ${current} (stack: [${stack.join(", ")}]).`,
            2,
        );
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: "Stack is empty – the depth-first traversal is complete.",
        codeLineNumber: 3,
        layout: "graph",
        meta: { visits },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Iterative DFS complete – visited ${visits} node(s).`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { visits },
    };
}

/** The DFS (Iterative) module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "This is depth-first search without recursion. An explicit stack holds vertices to explore: pop the top vertex, mark it visited, and push its unvisited neighbors. The traversal reaches the same depth-first order as the recursive version while making the hidden call stack visible and controllable.",
        invariants: [
            "The stack contains vertices that have been discovered but not fully explored.",
            "A vertex is visited at most once.",
            "Exploration proceeds as deep as possible along the most recently pushed branch.",
        ],
        correctness:
            "Pushing unvisited neighbors and always expanding the top of the stack simulates the recursive call stack exactly, so the order of first visits matches recursive DFS. Marking on pop ensures each vertex is processed once, and the search ends when the stack is empty, meaning every reachable vertex has been visited.",
        complexityRationale:
            "Each vertex is pushed once and each edge inspected a constant number of times, giving O(V + E) time; the explicit stack uses O(V) space.",
        uses: [
            "Avoiding recursion depth limits on large graphs",
            "Teaching the equivalence of implicit and explicit stacks",
            "A basis for iterative implementations of DFS-based algorithms",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, depth-first search",
            "Tarjan, Depth-First Search and Linear Graph Algorithms (1972)",
        ],
        workedExample:
            "From A with neighbors B and C, push B then C; popping C explores its branch before B, giving a depth-first order such as A, C, E, D, B depending on neighbor order. The explicit stack makes that choice of next vertex obvious at each step.",
    },
    id: "dfs-iterative",
    name: "DFS (Iterative)",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V)" },
    // Same graph as the recursive version for a direct comparison.
    defaultInput: {
        graph: { A: ["B", "C"], B: ["A", "D"], C: ["A", "E"], D: ["B", "E"], E: ["C", "D"] },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "push s onto the explicit stack",
        "pop the top vertex u and visit it",
        "push each unvisited neighbor of u",
        "repeat until the stack is empty",
        "done: vertices in depth-first order",
    ],
};

export default module;
