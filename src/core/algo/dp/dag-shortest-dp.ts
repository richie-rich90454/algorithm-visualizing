/**
 * dag-shortest-dp.ts – Shortest Path in a DAG (DP / topological)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a DAG, shortest paths from a source can be computed in O(V + E) by
 * processing vertices in topological order and relaxing edges once each. This
 * "DP over topological order" view makes the recurrence explicit:
 *
 *   dist[v] = min over in-edges (u→v) of dist[u] + w(u, v).
 *
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being finalized is YELLOW (comparing).
 *   - The edge being relaxed is BLUE (active).
 *   - The shortest path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The same idea as "shortest-path-dag" but framed as DP.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

/**
 * The DAG Shortest DP generator.
 *
 * @param input `{ graph, vertices, start, target }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            vertices?: string[];
            start?: string;
            target?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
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
        description: `DAG shortest paths from ${start} using topological DP.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { step },
    };
    step += 1;

    const buildFrame = (message: string, line = 1): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: { step },
    });

    // Topological order (Kahn's algorithm).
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

    // DP over the topological order.
    const dist = new Map<string, number>();
    const parent = new Map<string, string>();
    for (const v of vertices) {
        dist.set(v, Infinity);
    }
    dist.set(start, 0);

    for (const current of topo) {
        const currentDist = dist.get(current) ?? Infinity;
        if (currentDist === Infinity) {
            continue;
        }
        yield buildFrame(`Process ${current} in topological order.`, 2);
        step += 1;

        const node = nodeById.get(`node-${current}`);
        if (node) {
            node.state = "comparing";
            node.label = String(currentDist);
        }
        yield buildFrame(`Finalizing ${current} (distance ${currentDist}).`, 3);
        step += 1;

        for (const edge of edges) {
            edge.state = "idle";
        }
        for (const [neighbor, weight] of graph[current] ?? []) {
            const alt = currentDist + weight;
            if (alt < (dist.get(neighbor) ?? Infinity)) {
                dist.set(neighbor, alt);
                parent.set(neighbor, current);
                yield buildFrame(`Improve dist[${neighbor}] to ${alt} via ${current}.`, 1);
                step += 1;
            }

            const edge = edges.find(
                (e) => e.sourceId === `node-${current}` && e.targetId === `node-${neighbor}`,
            );
            if (edge) {
                edge.state = "active";
            }
            yield buildFrame(
                `Relaxing ${current} → ${neighbor}: alt ${alt}, dist ${dist.get(neighbor)}.`,
                3,
            );
            step += 1;
        }

        if (node) {
            node.state = "sorted";
        }
    }

    // Reconstruct and color the path.
    const path: string[] = [];
    const targetDist = dist.get(target) ?? Infinity;
    if (targetDist !== Infinity) {
        let cursor = target;
        while (cursor !== undefined) {
            path.push(cursor);
            cursor = parent.get(cursor) ?? "";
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
            targetDist === Infinity
                ? `${target} unreachable from ${start}.`
                : `Shortest path ${start} → ${target}: ${path.join(" → ")} (cost ${targetDist}).`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { distance: targetDist },
    };
}

/** The DAG Shortest DP module, registered with the engine. */
const module: AlgorithmModule = {

    education: {
        "intuition": "Shortest paths in a directed acyclic graph can be found by DP over a topological order rather than a priority queue. Each vertex's distance is the minimum over incoming edges of the predecessor distance plus the edge weight. Because every predecessor is finalized first, each edge is relaxed exactly once.",
        "invariants": [
            "dist[v] is the minimum path weight from the start to v.",
            "Topological order ensures all possible predecessors of v are settled before v.",
            "Unreachable vertices keep infinite distance."
        ],
        "correctness": "Any shortest path to v ends with an edge u to v where the prefix to u is itself shortest, so the recurrence over all in-neighbors captures the optimum. Topological processing makes those prefix values available, giving correct distances by induction. This is why the method works without repeated relaxation.",
        "complexityRationale": "A topological sort costs O(V + E) and relaxing each edge once is O(E), so total time is O(V + E). Distances and parent pointers take O(V) space.",
        "uses": [
            "Path finding in dependency graphs and spreadsheets",
            "Shortest route in acyclic road or pipeline networks",
            "Compilation and data-flow analysis"
        ],
        "references": [
            "Cormen et al., Introduction to Algorithms, Section 24.2",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6"
        ],
        "workedExample": "In the graph with A to B weight 3, B to D weight 4, D to E weight 2, and A to C weight 6, C to E weight 5, the DP finds A-B-D-E with cost 9, shorter than A-C-E at 11."
    },
    id: "dag-shortest-dp",
    name: "DAG Shortest Path (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(V + E)", space: "O(V)" },
    // A layered DAG; shortest A→E route is A→B→D→E (cost 9).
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
        "set up graph, indegrees, and dist[v] <- infinity",
        "base dist[start] <- 0 before topological processing; dist[v] <- min over in-edges u->v of dist[u] + w(u, v)",
        "process vertices in topological order from sources onward",
        "finalize each reachable vertex then relax outgoing edges",
        "track parent pointers on each strict improvement; answer <- dist[target] with path reconstructed via parents",
    ],
};

export default module;
