/**
 * dag-longest-dp.ts – Longest Path in a DAG (DP / topological)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a DAG, the longest path can be found in O(V + E) via topological DP:
 *
 *   dist[v] = max over in-edges (u→v) of dist[u] + w(u, v).
 *
 * The longest path problem is NP-hard in general graphs, but a DAG's
 * topological order makes it a simple DP.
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
 *   - The longest path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The mirror image of DAG shortest paths.
 *   - Longest paths in DAGs model scheduling/critical paths.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

/**
 * The DAG Longest DP generator.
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
        description: `DAG longest path from ${start} using topological DP.`,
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

    // Topological order.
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

    // DP: distances start at -Infinity; the source at 0.
    const dist = new Map<string, number>();
    const parent = new Map<string, string>();
    for (const v of vertices) {
        dist.set(v, -Infinity);
    }
    dist.set(start, 0);

    for (const current of topo) {
        const currentDist = dist.get(current) ?? -Infinity;
        if (currentDist === -Infinity) {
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
            if (alt > (dist.get(neighbor) ?? -Infinity)) {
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
    const targetDist = dist.get(target) ?? -Infinity;
    if (targetDist !== -Infinity) {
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
            targetDist === -Infinity
                ? `${target} unreachable from ${start}.`
                : `Longest path ${start} → ${target}: ${path.join(" → ")} (cost ${targetDist}).`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { distance: targetDist },
    };
}

/** The DAG Longest DP module, registered with the engine. */
const module: AlgorithmModule = {

    education: {
        "intuition": "The longest path in a directed acyclic graph is easy because a topological order guarantees all predecessors of a vertex are processed first. The DP sets dist[v] to the maximum of dist[u] plus edge weight over incoming edges. Tracking parent pointers then recovers the actual path.",
        "invariants": [
            "dist[v] is the maximum weight of any path from the start to v found so far.",
            "A vertex is finalized only after all its predecessors are finalized.",
            "Parent pointers always point along a real edge to a predecessor."
        ],
        "correctness": "In topological order every incoming neighbor of v appears earlier, so when v is processed all candidate path lengths are final. Taking the maximum over them gives the longest path to v by optimal substructure. Recording the improving parent reconstructs a path achieving that length.",
        "complexityRationale": "Each vertex is processed once and each edge relaxed once, giving O(V + E) time including the topological ordering. Distances and parents use O(V) space.",
        "uses": [
            "Critical path analysis in project scheduling",
            "Longest dependency chain in build systems",
            "Maximum-weight layering in acyclic networks"
        ],
        "references": [
            "Cormen et al., Introduction to Algorithms, Section 24.2",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6"
        ],
        "workedExample": "In the layered graph A to E, paths include A-B-D-E with weight 3+4+2=9 and A-C-E with weight 6+5=11. The DP reports 11 via A-C-E as the longest."
    },
    id: "dag-longest-dp",
    name: "DAG Longest Path (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(V + E)", space: "O(V)" },
    // Same layered DAG as the shortest version; longest A→E is A→C→E (cost 11).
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
        "set up graph, indegrees, and dist[v] <- negative infinity",
        "base dist[start] <- 0 before topological processing; dist[v] <- max over in-edges u->v of dist[u] + w(u, v)",
        "process vertices in topological order from sources onward",
        "finalize each reachable vertex then relax outgoing edges",
        "track parent pointers on each strict improvement; answer <- dist[target] with path reconstructed via parents",
    ],
};

export default module;
