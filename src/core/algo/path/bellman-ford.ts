/**
 * bellman-ford.ts – Bellman-Ford Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bellman-Ford finds shortest paths from a single source in a weighted graph,
 * *including graphs with negative edge weights* – something Dijkstra cannot
 * handle. It relaxes every edge V−1 times; after k rounds, all paths of up to
 * k edges have correct distances. A final extra round detects negative cycles:
 * if any distance still improves, a negative cycle is reachable and no finite
 * shortest path exists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V × E) – V−1 rounds, each relaxing all E edges
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being relaxed is BLUE (active).
 *   - The vertex whose distance improved is YELLOW (comparing).
 *   - Settled/final vertices are GREEN (sorted).
 *   - The final shortest path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Slower than Dijkstra but handles negative weights.
 *   - Negative cycles make shortest paths undefined – worth teaching clearly.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

/**
 * The Bellman-Ford generator.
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
            start,
            target,
        ]),
    ];
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    let step = 0;
    const dist = new Map<string, number>();
    const predecessor = new Map<string, string>();
    const edgeList: Array<{ from: string; to: string; weight: number }> = [];

    for (const v of vertices) {
        dist.set(v, Infinity);
    }
    dist.set(start, 0);

    // Flatten the weighted adjacency list into a plain edge list.
    for (const [from, neighbors] of Object.entries(graph)) {
        for (const [to, weight] of neighbors) {
            edgeList.push({ from, to, weight });
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Bellman-Ford from ${start} – distances set, relaxing every edge V-1 times.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { relaxed: 0, visits: 0 },
    };
    step += 1;

    const buildFrame = (message: string, line = 2): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: { relaxed: 0, visits: 0 },
    });

    let relaxedAny = false;

    // V−1 relaxation rounds.
    for (let round = 0; round < vertices.length - 1; round += 1) {
        relaxedAny = false;

        for (const { from, to, weight } of edgeList) {
            const fromDist = dist.get(from) ?? Infinity;
            if (fromDist === Infinity) {
                continue;
            }
            const alt = fromDist + weight;
            if (alt < (dist.get(to) ?? Infinity)) {
                // Reset all edge states to idle before marking new active edges.
                for (const edge of edges) {
                    edge.state = "idle";
                }
                dist.set(to, alt);
                predecessor.set(to, from);
                relaxedAny = true;

                const edge = edges.find(
                    (e) => e.sourceId === `node-${from}` && e.targetId === `node-${to}`,
                );
                if (edge) {
                    edge.state = "active";
                }
                const node = nodeById.get(`node-${to}`);
                if (node) {
                    node.state = "comparing";
                    node.label = String(alt);
                }
                yield buildFrame(
                    `Round ${round + 1}: relaxing edge ${from} → ${to} (weight ${weight}), improved distance to ${alt}.`,
                    2,
                );
                step += 1;
            }
        }

        yield buildFrame(
            relaxedAny
                ? `Round ${round + 1} complete – distances improved, continuing relaxation.`
                : `Round ${round + 1} complete – no changes, distances stabilizing.`,
            1,
        );
        step += 1;
    }

    // Negative-cycle detection: one extra full pass.
    let hasNegativeCycle = false;
    for (const { from, to, weight } of edgeList) {
        const fromDist = dist.get(from) ?? Infinity;
        if (fromDist !== Infinity && fromDist + weight < (dist.get(to) ?? Infinity)) {
            hasNegativeCycle = true;
            break;
        }
    }

    yield buildFrame(
        hasNegativeCycle
            ? "Extra pass found an improvement – a negative cycle is reachable."
            : "Extra pass found no improvement – no negative cycle.",
        3,
    );
    step += 1;

    // Reconstruct the shortest path (only when finite).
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
            ? "Negative cycle detected – no finite shortest paths exist."
            : dist.get(target) === Infinity
              ? `${target} is unreachable from ${start}.`
              : `Shortest path ${start} → ${target}: ${path.join(" → ")} (cost ${dist.get(target)}).`,
        codeLineNumber: 4,
        layout: "graph",
        meta: {
            settled: vertices.length,
            visits: edgeList.length,
            negativeCycle: hasNegativeCycle,
            distance: dist.get(target) ?? Infinity,
            path: path.join("→"),
        },
    };
}

/** The Bellman-Ford module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Relax every edge repeatedly. After k passes, the known distances are at most the best path using k edges. Since a simple shortest path uses at most V-1 edges, V-1 passes suffice, and one more pass detects negative cycles.",
        invariants: [
            "After pass k, each distance is no larger than the true shortest path using at most k edges.",
        ],
        correctness:
            "Each pass considers every edge, so any path of length k+1 is formed by extending a path of length k; relaxation captures it. With no negative cycle, an optimal path is simple and has at most V-1 edges, so distances converge. A further improvement implies a negative cycle.",
        complexityRationale:
            "V-1 passes over E edges give O(VE) time and O(V) space, slower than Dijkstra but able to handle negative edge weights.",
        uses: [
            "Graphs with negative edge weights",
            "Negative-cycle detection in currency arbitrage",
            "Distributed routing protocols such as distance vector",
        ],
        references: [
            "Bellman, On a Routing Problem, 1958",
            "Ford and Fulkerson, Flows in Networks, 1962",
            "CLRS, Introduction to Algorithms, Chapter 24",
        ],
        workedExample:
            "Edges A->B cost 4, A->C cost 5, C->B cost -2. Pass 1 sets B=4, C=5, then relaxes B to 3 via C. Pass 2 makes no change, so distances are final: B=3, C=5.",
    },
    id: "bellman-ford",
    name: "Bellman-Ford",
    category: "shortest-path",
    complexity: { time: "O(V × E)", space: "O(V)" },
    // Contains a negative edge (B→C = −3) that Dijkstra would reject.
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
        "dist[s] ← 0, dist[v] ← ∞ for v ≠ s",
        "repeat V-1 rounds: for each edge u→v, relax it",
        "if dist[u]+w < dist[v]: update dist[v] via u",
        "after the rounds: one more pass detects a negative cycle",
        "done: reconstruct path to t via predecessors",
    ],
};

export default module;
