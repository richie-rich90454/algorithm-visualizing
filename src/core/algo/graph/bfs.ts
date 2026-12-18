/**
 * bfs.ts – Breadth-First Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Breadth-first search explores a graph level by level. From the source, it
 * visits every vertex at distance 1, then every vertex at distance 2, and so
 * on, using a queue to remember "the next vertices to visit". Because it
 * expands in rings, the first time BFS reaches a vertex, the path taken to it
 * is guaranteed to be a *shortest path* (in unweighted graphs).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V) for the queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being dequeued and visited is YELLOW (comparing).
 *   - Vertices waiting in the queue are ORANGE (visited).
 *   - The edge across which a vertex is discovered is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Level-order traversal; the natural contrast to DFS's depth-first order.
 *   - Provides shortest paths in unweighted graphs, which is why it is the
 *     go-to for "minimum number of moves" problems.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

/**
 * The BFS generator.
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
        description: `Starting breadth-first search from ${start}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { visits },
    };
    step += 1;

    // The queue: vertices discovered but not yet expanded (FIFO discipline).
    const queue: string[] = [start];
    visited.add(start);
    visits += 1;

    const startNode = nodeById.get(`node-${start}`);
    if (startNode) {
        startNode.state = "visited";
    }

    while (queue.length > 0) {
        // Dequeue the oldest discovered vertex.
        const current = queue.shift();
        if (!current) {
            continue;
        }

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
            meta: { visits, queueSize: queue.length },
        });

        yield buildFrame(`Dequeuing and visiting ${current} (queue: [${queue.join(", ")}]).`, 1);
        step += 1;

        // Reset all edge states to idle before marking new active edges.
        for (const edge of edges) {
            edge.state = "idle";
        }

        // Enqueue every unvisited neighbor – they form the next level.
        for (const neighbor of adjacency[current] ?? []) {
            if (visited.has(neighbor)) {
                continue;
            }
            visited.add(neighbor);
            visits += 1;
            queue.push(neighbor);

            const edge = edges.find(
                (e) => e.sourceId === `node-${current}` && e.targetId === `node-${neighbor}`,
            );
            if (edge) {
                edge.state = "active";
            }
            const neighborNode = nodeById.get(`node-${neighbor}`);
            if (neighborNode) {
                neighborNode.state = "visited";
            }
        }

        // This vertex's level is fully expanded.
        if (currentNode) {
            currentNode.state = "visited";
        }

        yield buildFrame(
            `Expanded ${current} – enqueued its unvisited neighbors (queue: [${queue.join(", ")}]).`,
            2,
        );
        step += 1;
    }

    // The queue is empty: the do-while loop condition (line 3) fails here.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: "Queue is empty – every reachable vertex has been visited.",
        codeLineNumber: 3,
        layout: "graph",
        meta: { visits },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `BFS complete – visited ${visits} node(s) level by level.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { visits },
    };
}

/** The BFS module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Explore a graph layer by layer. Start at the source, visit all its neighbors, then all their neighbors, using a queue so vertices are processed in the order discovered.",
        invariants: [
            "The queue holds discovered vertices in nondecreasing distance from the source.",
            "Once dequeued, a vertex has the shortest possible distance.",
        ],
        correctness:
            "Because edges have unit weight, any vertex at distance d+1 is reached from a vertex at distance d. Processing in queue order means all distance-d vertices are handled first, so the first time a vertex is discovered its distance is minimal.",
        complexityRationale:
            "Every vertex is enqueued at most once and every edge is examined a constant number of times: O(V + E) time and O(V) space for the queue and distance arrays.",
        uses: [
            "Shortest paths in unweighted graphs",
            "Web crawlers and social-network friend suggestions",
            "Flood fill and connected-component labeling",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 22",
            "Sedgewick and Wayne, Algorithms, Section 4.1",
        ],
        workedExample:
            "From A with edges A-B, A-C, B-D, C-D: visit A, enqueue B and C at distance 1. Visit B, discover D at distance 2. Visit C, D is already discovered. Visit D. Distances are A=0, B=1, C=1, D=2.",
    },
    id: "bfs",
    name: "BFS",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V)" },
    // Same graph as DFS so the traversal orders can be contrasted.
    defaultInput: {
        graph: { A: ["B", "C"], B: ["A", "D"], C: ["A", "E"], D: ["B", "E"], E: ["C", "D"] },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "mark s visited, enqueue s",
        "dequeue the oldest vertex u",
        "mark and enqueue each unvisited neighbor of u",
        "repeat until the queue is empty",
        "done: vertices in level order, first visit is shortest",
    ],
};

export default module;
