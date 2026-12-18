/**
 * gabow-scc.ts – Gabow's Algorithm (Strongly Connected Components)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Gabow's algorithm is the iterative cousin of Tarjan's SCC algorithm. Where
 * Tarjan tracks a single `lowlink` value per vertex, Gabow keeps two stacks:
 *
 *   - `stack`     – the vertices of the current DFS path (candidates for the
 *                   current SCC).
 *   - `pathStack` – a mirror that remembers where each new SCC boundary sits.
 *
 * When a back edge is found, the path stack is popped back, and when a vertex
 * finishes as the root of a component, everything above its boundary on the
 * main stack is popped into one SCC.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V) – two explicit stacks, no recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices on the DFS stack are YELLOW (comparing).
 *   - Popped SCCs are colored per component (sorted / path / highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Same O(V + E) as Tarjan, but iterative and using two stacks.
 *   - A great bridge between the recursive Tarjan version and fully
 *     iterative graph algorithms.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

/**
 * The Gabow SCC generator.
 *
 * @param input The graph as an adjacency list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B"],
        B: ["C", "E"],
        C: ["A", "F"],
        D: ["C"],
        E: ["D"],
        F: ["F"],
    };

    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    let step = 0;
    let nextIndex = 0;
    const index = new Map<string, number>();
    const stack: string[] = [];
    const pathStack: string[] = [];
    const components: string[][] = [];

    // Frame 0: the untouched graph.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: "Gabow's algorithm – iterative SCC with two stacks.",
        codeLineNumber: 0,
        layout: "graph",
        meta: { components: components.length },
    };
    step += 1;

    const buildFrame = (message: string, line = 2): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: { components: components.length },
    });

    const componentColors = ["sorted", "path", "highlight"] as const;

    // Process each unvisited vertex.
    for (const start of vertices) {
        if (index.get(start) !== undefined) {
            continue;
        }

        // Push the start vertex onto both stacks and assign its index.
        index.set(start, nextIndex);
        nextIndex += 1;
        stack.push(start);
        pathStack.push(start);

        const startNode = nodeById.get(`node-${start}`);
        if (startNode) {
            startNode.state = "comparing";
        }
        yield buildFrame(`Starting DFS from ${start}.`, 1);
        step += 1;

        // Iterative DFS using an explicit work stack of (vertex, neighborPos).
        type Work = { vertex: string; pos: number };
        const work: Work[] = [{ vertex: start, pos: 0 }];

        while (work.length > 0) {
            const frame = work[work.length - 1];
            if (!frame) {
                break;
            }
            const { vertex, pos } = frame;
            const neighbors = adjacency[vertex] ?? [];

            if (pos < neighbors.length) {
                frame.pos += 1;
                const neighbor = neighbors[pos];
                if (neighbor === undefined) {
                    continue;
                }

                if (index.get(neighbor) === undefined) {
                    // Tree edge: discover the neighbor.
                    index.set(neighbor, nextIndex);
                    nextIndex += 1;
                    stack.push(neighbor);
                    pathStack.push(neighbor);

                    const neighborNode = nodeById.get(`node-${neighbor}`);
                    if (neighborNode) {
                        neighborNode.state = "comparing";
                    }
                    yield buildFrame(`Descending into ${neighbor}.`, 1);
                    step += 1;

                    work.push({ vertex: neighbor, pos: 0 });
                } else if (stack.includes(neighbor)) {
                    // Back edge to a vertex still on the main stack (not yet
                    // assigned to a component): contract the path stack past
                    // every boundary newer than it.
                    while (
                        pathStack.length > 0 &&
                        (index.get(pathStack[pathStack.length - 1] ?? "") ?? 0) >
                            (index.get(neighbor) ?? 0)
                    ) {
                        pathStack.pop();
                    }
                    yield buildFrame(
                        `Back edge from ${vertex} to ${neighbor} – shrinking the path.`,
                        2,
                    );
                    step += 1;
                }
            } else {
                // All neighbors processed: finish this vertex.
                work.pop();
                if (pathStack[pathStack.length - 1] === vertex) {
                    // Vertex is the root of an SCC: pop everything above its
                    // boundary on the main stack.
                    pathStack.pop();
                    const component: string[] = [];
                    let popped: string | undefined;
                    do {
                        popped = stack.pop();
                        if (popped) {
                            component.push(popped);
                        }
                    } while (popped !== vertex && popped !== undefined);

                    components.push(component);
                    const color = componentColors[(components.length - 1) % componentColors.length];
                    for (const member of component) {
                        const memberNode = nodeById.get(`node-${member}`);
                        if (memberNode) {
                            memberNode.state = color;
                        }
                    }
                    yield buildFrame(`SCC #${components.length}: {${component.join(", ")}}.`, 3);
                    step += 1;
                }
            }
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Gabow complete – found ${components.length} strongly connected component(s).`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { components: components.length },
    };
}

/** The Gabow SCC module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Gabow's algorithm is an iterative cousin of Tarjan's strongly connected components method. Instead of a lowlink number it keeps two stacks: one holding the vertices of the current DFS path and a second marking where each new component boundary begins. A back edge trims the path stack, and when a root finishes, everything above its boundary pops as one SCC.",
        invariants: [
            "The vertex stack holds candidates for the current strongly connected component.",
            "The path stack records boundaries separating finished components.",
            "A vertex finishing as root pops exactly one strongly connected component.",
        ],
        correctness:
            "Back edges to stacked vertices show that all vertices above the boundary are mutually reachable, so they form one SCC. Popping at the root boundary is safe because no edge from a finished component to an unfinished one can remain unnoticed after the DFS completes, mirroring Tarjan's lowlink argument without recursion.",
        complexityRationale:
            "Each vertex and edge is processed a constant number of times, giving O(V + E) time; the two explicit stacks use O(V) space.",
        uses: [
            "Strongly connected component decomposition without recursion",
            "Compiling regular expressions and automata minimization",
            "Preprocessing for condensation graphs",
        ],
        references: [
            "Gabow, A Linear-Time Algorithm for a Special Case of Disjoint Set Union (1985)",
            "Tarjan, Depth-First Search and Linear Graph Algorithms (1972)",
        ],
        workedExample:
            "In the graph with cycle A-B-C-A, tail D to C, chain E to D, and self-loop F, DFS from A trims the path stack at the back edge C to A. Later B→E→D→C closes back into the same component, so {A, B, C, D, E} pops as one SCC, and the self-loop F pops as the second.",
    },
    id: "gabow-scc",
    name: "Gabow SCC",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V)" },
    // Same SCC test graph as Tarjan/Kosaraju for comparison.
    defaultInput: {
        graph: {
            A: ["B"],
            B: ["C", "E"],
            C: ["A", "F"],
            D: ["C"],
            E: ["D"],
            F: ["F"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "push the start vertex onto the vertex stack and the path stack",
        "follow a tree edge: index the neighbor and push it on both stacks",
        "back edge to a stacked vertex: pop the path stack past it",
        "finished path-stack top: pop one SCC off the vertex stack",
        "repeat for every unvisited vertex; done: every strongly connected component listed",
    ],
};

export default module;
