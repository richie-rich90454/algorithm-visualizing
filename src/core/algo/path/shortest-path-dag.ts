/**
 * shortest-path-dag.ts – Shortest Path in a DAG (topological DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a directed acyclic graph (DAG), the shortest path from a source to every
 * vertex can be found in linear time by processing vertices in topological
 * order and relaxing each vertex's outgoing edges exactly once. This works
 * because a topological order guarantees that all predecessors of a vertex are
 * processed before it, so by the time we relax a vertex its distance is final.
 * It even handles negative weights – no Bellman-Ford rounds needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) – a topological sort plus one relaxation pass
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being processed in topological order is YELLOW (comparing).
 *   - The edge being relaxed is BLUE (active).
 *   - Final distances are GREEN (sorted).
 *   - The shortest path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The fastest possible single-source shortest path algorithm – but only
 *     for DAGs.
 *   - A beautiful example of how topological order unlocks linear-time DP.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

/**
 * The Shortest Path DAG generator.
 *
 * @param input `{ graph, vertices?, start?, target? }` – a weighted DAG
 *        adjacency list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            vertices?: string[];
            start?: string;
            target?: string;
        } | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 3],
            ["C", 6],
        ],
        B: [
            ["C", 2],
            ["D", 4],
        ],
        C: [
            ["D", 1],
            ["E", 5],
        ],
        D: [["E", 2]],
        E: [],
    };
    const vertices = task.vertices ?? [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((neighbors) => neighbors.map(([v]) => v)),
        ]),
    ];
    const start = task.start ?? "A";
    const target = task.target ?? "E";

    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    let step = 0;

    // Frame 0: the untouched graph.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Shortest path in a DAG from ${start} to ${target} – distances set, sorting topologically.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { settled: 0, visits: 0 },
    };
    step += 1;

    const buildFrame = (message: string, line = 2): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: {},
    });

    // ------------------------------------------------------------------
    // Topological order via Kahn's algorithm on the unweighted structure.
    // ------------------------------------------------------------------
    const inDegree = new Map<string, number>();
    for (const v of vertices) {
        inDegree.set(v, 0);
    }
    for (const neighbors of Object.values(graph)) {
        for (const [to] of neighbors) {
            inDegree.set(to, (inDegree.get(to) ?? 0) + 1);
        }
    }

    const queue: string[] = vertices.filter((v) => (inDegree.get(v) ?? 0) === 0);
    const topo: string[] = [];
    while (queue.length > 0) {
        const current = queue.shift();
        if (!current) {
            continue;
        }
        topo.push(current);
        for (const [neighbor] of graph[current] ?? []) {
            inDegree.set(neighbor, (inDegree.get(neighbor) ?? 0) - 1);
            if ((inDegree.get(neighbor) ?? 0) === 0) {
                queue.push(neighbor);
            }
        }
    }

    yield buildFrame(`Topological order: ${topo.join(" → ")} – predecessors come first.`, 1);
    step += 1;

    // ------------------------------------------------------------------
    // DP relaxation over the topological order.
    // ------------------------------------------------------------------
    const dist = new Map<string, number>();
    const predecessor = new Map<string, string>();
    for (const v of vertices) {
        dist.set(v, Infinity);
    }
    dist.set(start, 0);

    for (const current of topo) {
        const currentDist = dist.get(current) ?? Infinity;
        if (currentDist === Infinity) {
            continue;
        }

        const node = nodeById.get(`node-${current}`);
        if (node) {
            node.state = "comparing";
            node.label = String(currentDist);
        }
        yield buildFrame(
            `Processing ${current} in topological order (final distance ${currentDist}).`,
            2,
        );
        step += 1;

        // Relax each outgoing edge exactly once.
        for (const [neighbor, weight] of graph[current] ?? []) {
            // Reset all edge states to idle before marking new active edges.
            for (const edge of edges) {
                edge.state = "idle";
            }
            const alt = currentDist + weight;
            if (alt < (dist.get(neighbor) ?? Infinity)) {
                dist.set(neighbor, alt);
                predecessor.set(neighbor, current);
            }

            const edge = edges.find(
                (e) => e.sourceId === `node-${current}` && e.targetId === `node-${neighbor}`,
            );
            if (edge) {
                edge.state = "active";
            }
            const neighborNode = nodeById.get(`node-${neighbor}`);
            if (neighborNode) {
                neighborNode.label = String(dist.get(neighbor) ?? Infinity);
            }
            yield buildFrame(
                `Relaxing edge ${current} → ${neighbor} (weight ${weight}), new distance ${dist.get(neighbor)}.`,
                3,
            );
            step += 1;
        }

        if (node) {
            node.state = "sorted";
        }
    }

    // Reconstruct and color the shortest path.
    const path: string[] = [];
    if (dist.get(target) !== Infinity) {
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
        description:
            dist.get(target) === Infinity
                ? `${target} is unreachable from ${start}.`
                : `Shortest path ${start} → ${target}: ${path.join(" → ")} (cost ${dist.get(target)}).`,
        codeLineNumber: 4,
        layout: "graph",
        meta: {
            settled: topo.length,
            visits: topo.length,
            distance: dist.get(target) ?? Infinity,
            path: path.join("→"),
        },
    };
}

/** The Shortest Path DAG module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "In a directed acyclic graph, shortest paths can be found in linear time by processing vertices in topological order and relaxing each outgoing edge once. A topological order guarantees all predecessors of a vertex are handled before it, so its distance is already final when processed, and this even works with negative weights.",
        invariants: [
            "A vertex is processed only after all its predecessors.",
            "When a vertex is processed, its distance is final.",
            "Relaxing each edge once is sufficient because there are no cycles.",
        ],
        correctness:
            "Every path into a vertex comes from a predecessor processed earlier, so by induction its tentative distance after all predecessors are relaxed is the true shortest. No later update can occur because no edge returns from a later vertex, making the final distances correct.",
        complexityRationale:
            "One topological sort plus one edge pass costs O(V + E) time and uses O(V) space for distances and the order.",
        uses: [
            "Shortest paths in dependency and scheduling DAGs",
            "Finding critical paths with negative weights allowed",
            "Dynamic programming on acyclic structures",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, DAG shortest paths",
            "Kahn, Topological sorting of large networks (1962)",
        ],
        workedExample:
            "With topological order A, B, C, D, E, start dist A 0. Relaxing A sets B 3 and C 6; B improves C to 5 and D to 7; C improves D to 6 and E to 10; D improves E to 8. The final distance to E is 8.",
    },
    id: "shortest-path-dag",
    name: "Shortest Path in a DAG",
    category: "shortest-path",
    complexity: { time: "O(V + E)", space: "O(V)" },
    // A small layered DAG with a clear shortest route A→B→C→D→E (cost 8).
    defaultInput: {
        graph: {
            A: [
                ["B", 3],
                ["C", 6],
            ],
            B: [
                ["C", 2],
                ["D", 4],
            ],
            C: [
                ["D", 1],
                ["E", 5],
            ],
            D: [["E", 2]],
            E: [],
        },
        vertices: ["A", "B", "C", "D", "E"],
        start: "A",
        target: "E",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "dist[s] ← 0, dist[v] ← ∞ for v ≠ s",
        "compute topological order via Kahn's algorithm",
        "process each vertex u in topological order",
        "for each edge u→v: if dist[u]+w < dist[v], update dist[v]",
        "done: reconstruct path to t via predecessors",
    ],
};

export default module;
