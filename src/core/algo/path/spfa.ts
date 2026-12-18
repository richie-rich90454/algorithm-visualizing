/**
 * spfa.ts – Shortest Path Faster Algorithm (SPFA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SPFA is an optimization of Bellman-Ford that uses a queue. Instead of
 * relaxing every edge in every round, it only relaxes edges leaving vertices
 * whose own distance changed recently. A vertex is enqueued when it improves;
 * when dequeued, its outgoing edges are relaxed. This typically visits far
 * fewer edges than Bellman-Ford, and the same negative-cycle detection applies:
 * a vertex that gets enqueued V+1 times lies on a negative cycle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V × E) worst, but often O(E) in practice
 *   Space: O(V) for the queue and in-queue flags
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being processed from the queue is YELLOW (comparing).
 *   - The edge being relaxed is BLUE (active).
 *   - Improved vertices are ORANGE (visited).
 *   - The final shortest path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Handles negative edges, like Bellman-Ford, but is usually much faster.
 *   - The queue can reprocess a vertex many times – that is the cost of
 *     avoiding a full round of relaxation.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

/**
 * The SPFA generator.
 *
 * @param input `{ graph, start, target }` with a weighted adjacency list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            start?: string;
            target?: string;
        } | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 4],
            ["C", 5],
        ],
        B: [
            ["C", -3],
            ["D", 2],
        ],
        C: [
            ["D", 6],
            ["E", 1],
        ],
        D: [
            ["E", -2],
            ["F", 3],
        ],
        E: [["F", 2]],
        F: [],
    };
    const start = task.start ?? "A";
    const target = task.target ?? "F";

    const vertices = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((neighbors) => neighbors.map(([v]) => v)),
        ]),
    ];
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    let step = 0;
    const dist = new Map<string, number>();
    const predecessor = new Map<string, string>();
    const inQueue = new Set<string>();
    const enqueueCount = new Map<string, number>();

    for (const v of vertices) {
        dist.set(v, Infinity);
        enqueueCount.set(v, 0);
    }
    dist.set(start, 0);

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `SPFA from ${start} to ${target} – distances set, queue holds only improved vertices.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { settled: 0, visits: 0 },
    };
    step += 1;

    // Seed the queue with the source.
    const queue: string[] = [start];
    inQueue.add(start);
    enqueueCount.set(start, 1);

    const buildFrame = (message: string, line = 2): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: { queueSize: queue.length, visits: 0 },
    });

    let hasNegativeCycle = false;

    while (queue.length > 0) {
        // Dequeue and process the next improved vertex.
        const current = queue.shift();
        if (!current) {
            continue;
        }
        inQueue.delete(current);

        const currentDist = dist.get(current) ?? Infinity;
        const node = nodeById.get(`node-${current}`);
        if (node) {
            node.state = "comparing";
            node.label = String(currentDist);
        }
        yield buildFrame(
            `Dequeued ${current} with distance ${currentDist}, relaxing its outgoing edges.`,
            1,
        );
        step += 1;

        // Relax every outgoing edge of the dequeued vertex.
        for (const [neighbor, weight] of graph[current] ?? []) {
            const alt = currentDist + weight;
            if (alt < (dist.get(neighbor) ?? Infinity)) {
                // Reset all edge states to idle before marking new active edges.
                for (const edge of edges) {
                    edge.state = "idle";
                }
                dist.set(neighbor, alt);
                predecessor.set(neighbor, current);

                // Enqueue the improved vertex if it is not already queued.
                if (!inQueue.has(neighbor)) {
                    queue.push(neighbor);
                    inQueue.add(neighbor);
                    const count = (enqueueCount.get(neighbor) ?? 0) + 1;
                    enqueueCount.set(neighbor, count);
                    // Enqueued V+1 times ⇒ negative cycle reachable.
                    if (count > vertices.length) {
                        hasNegativeCycle = true;
                    }
                    yield buildFrame(
                        `Enqueued ${neighbor} (${count} enqueue(s)); more than V would signal a negative cycle.`,
                        3,
                    );
                    step += 1;
                }

                const edge = edges.find(
                    (e) => e.sourceId === `node-${current}` && e.targetId === `node-${neighbor}`,
                );
                if (edge) {
                    edge.state = "active";
                }
                const neighborNode = nodeById.get(`node-${neighbor}`);
                if (neighborNode) {
                    neighborNode.state = "visited";
                    neighborNode.label = String(alt);
                }
                yield buildFrame(
                    `Relaxing edge ${current} → ${neighbor} (weight ${weight}), new distance ${alt}.`,
                    2,
                );
                step += 1;
            }
        }

        if (node) {
            node.state = "visited";
        }
        if (hasNegativeCycle) {
            break;
        }
    }

    // Reconstruct and color the shortest path.
    const path: string[] = [];
    if (!hasNegativeCycle && dist.get(target) !== Infinity) {
        let cursor = target;
        while (cursor !== undefined) {
            path.push(cursor);
            cursor = predecessor.get(cursor) ?? "";
            if (cursor === "") {
                break;
            }
        }
        path.reverse();
        for (let i = 0; i < path.length - 1; i += 1) {
            const edge = edges.find(
                (e) => e.sourceId === `node-${path[i]}` && e.targetId === `node-${path[i + 1]}`,
            );
            if (edge) {
                edge.state = "path";
            }
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: hasNegativeCycle
            ? "Negative cycle detected via excessive re-enqueues."
            : dist.get(target) === Infinity
              ? `${target} is unreachable from ${start}.`
              : `Shortest path ${start} → ${target}: ${path.join(" → ")} (cost ${dist.get(target)}).`,
        codeLineNumber: 4,
        layout: "graph",
        meta: {
            settled: vertices.length,
            visits: vertices.length,
            negativeCycle: hasNegativeCycle,
            distance: dist.get(target) ?? Infinity,
            path: path.join("→"),
        },
    };
}

/** The SPFA module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "SPFA is a queue-based optimization of Bellman-Ford. Instead of relaxing every edge in every round, it only relaxes edges out of vertices whose distance just improved. A vertex is enqueued when it changes, and if any vertex is enqueued V+1 times a negative cycle is detected.",
        invariants: [
            "Only vertices with changed distances sit in the queue.",
            "Whenever a distance decreases, the vertex is re-enqueued.",
            "A vertex enqueued V+1 times lies on or reaches a negative cycle.",
        ],
        correctness:
            "Relaxing exactly the edges out of changed vertices is sufficient because only a changed distance can improve a neighbor. When the queue empties no edge can relax, giving the Bellman-Ford optimality condition. Repeated enqueues beyond V indicate endless improvement, which only a negative cycle can cause.",
        complexityRationale:
            "The worst case is O(V E) matching Bellman-Ford, though typical graphs are much faster; the queue, distance array, and in-queue flags use O(V) space.",
        uses: [
            "Shortest paths with negative edges in practice",
            "Difference constraint systems",
            "A faster typical-case replacement for Bellman-Ford",
        ],
        references: [
            "Moore, A Fast Algorithm for Multipath Routing (1959)",
            "Bellman, On a Routing Problem (1958)",
        ],
        workedExample:
            "From A, only A is queued; relaxing its edges queues B and C. When B's negative edge improves C, C is enqueued again. Processing continues until no distance changes, producing correct shortest distances to F; more than V enqueues would signal a negative cycle.",
    },
    id: "spfa",
    name: "SPFA",
    category: "shortest-path",
    complexity: { time: "O(V × E)", space: "O(V)" },
    // Same negative-edge graph as Bellman-Ford for comparison.
    defaultInput: {
        graph: {
            A: [
                ["B", 4],
                ["C", 5],
            ],
            B: [
                ["C", -3],
                ["D", 2],
            ],
            C: [
                ["D", 6],
                ["E", 1],
            ],
            D: [
                ["E", -2],
                ["F", 3],
            ],
            E: [["F", 2]],
            F: [],
        },
        start: "A",
        target: "F",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "dist[s] ← 0, others ∞, queue ← [s]; repeat until the queue is empty",
        "dequeue u with current distance dist[u]",
        "for each edge u→v with weight w: relax it",
        "if dist[u]+w < dist[v]: update dist[v], enqueue v and count enqueues",
        "done: V+1 enqueues mean a negative cycle; else reconstruct path to t",
    ],
};

export default module;
