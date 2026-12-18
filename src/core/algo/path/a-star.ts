/**
 * a-star.ts – A* Search Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A* is the workhorse of pathfinding in games and robotics. Like Dijkstra, it
 * maintains tentative distances and settles the smallest; but it steers the
 * search toward the goal by adding a *heuristic* estimate h(n) of the
 * remaining cost to the target. The priority of a vertex is f(n) = g(n) + h(n),
 * where g(n) is the real cost so far. With an admissible heuristic (one that
 * never overestimates), A* is guaranteed to find the optimal path while
 * exploring far fewer vertices than Dijkstra.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log V) worst (with a heap), but typically far less in practice
 *   Space: O(V) for the open set and bookkeeping maps
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being expanded is YELLOW (comparing).
 *   - The edge being relaxed is BLUE (active).
 *   - Closed vertices are GREEN (sorted).
 *   - The final path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal when the heuristic is admissible (never overestimates).
 *   - h = 0 everywhere reduces A* to Dijkstra – a neat observation.
 *   - The heuristic quality trades optimality vs. speed.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

/**
 * The A* generator.
 *
 * @param input `{ graph, start, target, heuristic? }` – a weighted adjacency
 *        list plus a coordinate-based heuristic per vertex (a simple map of
 *        "straight-line-ish" estimates works for teaching).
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
            ["C", 2],
        ],
        B: [
            ["D", 5],
            ["E", 3],
        ],
        C: [
            ["B", 1],
            ["D", 8],
        ],
        D: [
            ["E", 2],
            ["F", 6],
        ],
        E: [["F", 1]],
        F: [],
    };
    const start = task.start ?? "A";
    const target = task.target ?? "F";

    const vertices = Object.keys(graph);
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    // A simple admissible heuristic for the default graph: estimates to F.
    // Callers may supply their own; otherwise unknown graphs fall back to 0,
    // which is always admissible (A* then behaves like Dijkstra).
    const DEFAULT_HEURISTIC: Record<string, number> = {
        A: 5,
        B: 3,
        C: 4,
        D: 2,
        E: 1,
        F: 0,
    };
    const providedHeuristic = (task as { heuristic?: Record<string, number> }).heuristic;
    const heuristic: Record<string, number> =
        providedHeuristic ?? (task.graph === undefined && target === "F" ? DEFAULT_HEURISTIC : {});
    const h = (vertex: string): number => heuristic[vertex] ?? 0;

    let step = 0;
    let expandedCount = 0;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `A* from ${start} to ${target} – g-scores set, prioritizing f(n) = g(n) + h(n).`,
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
        meta: { settled: expandedCount, visits: expandedCount },
    });

    // g-cost and bookkeeping.
    const gScore = new Map<string, number>();
    const fScore = new Map<string, number>();
    const predecessor = new Map<string, string>();
    const closed = new Set<string>();

    for (const v of vertices) {
        gScore.set(v, Infinity);
        fScore.set(v, Infinity);
    }
    gScore.set(start, 0);
    fScore.set(start, h(start));

    // The open set: vertices discovered but not yet expanded.
    const open = new Set<string>([start]);

    while (open.size > 0) {
        // Pick the open vertex with the smallest f-score.
        let current = "";
        let bestF = Infinity;
        for (const v of open) {
            const f = fScore.get(v) ?? Infinity;
            if (f < bestF) {
                bestF = f;
                current = v;
            }
        }

        if (current === "") {
            break;
        }

        // Goal reached: reconstruct the path.
        if (current === target) {
            yield buildFrame(`${current} is the target – reconstructing the path.`, 2);
            step += 1;
            const path: string[] = [];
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
            yield {
                stepNumber: step,
                entities: nodes.map((n) => ({ ...n })),
                edges: edges.map((e) => ({ ...e })),
                description: `A* found shortest path ${path.join(" → ")} with cost ${gScore.get(target)}.`,
                codeLineNumber: 5,
                layout: "graph",
                meta: {
                    settled: expandedCount,
                    visits: expandedCount,
                    distance: gScore.get(target) ?? Infinity,
                    path: path.join("→"),
                },
            };
            return;
        }

        // Expand the best vertex.
        open.delete(current);
        closed.add(current);
        expandedCount += 1;

        const node = nodeById.get(`node-${current}`);
        if (node) {
            node.state = "comparing";
            node.label = String(gScore.get(current) ?? Infinity);
        }
        yield buildFrame(
            `Expanding ${current} with smallest f-score (g=${gScore.get(current)}, h=${h(current)}, f=${fScore.get(current)}).`,
            1,
        );
        step += 1;

        // Relax each neighbor.
        for (const [neighbor, weight] of graph[current] ?? []) {
            if (closed.has(neighbor)) {
                continue;
            }
            // Reset all edge states to idle before marking new active edges.
            for (const edge of edges) {
                edge.state = "idle";
            }
            const tentativeG = (gScore.get(current) ?? Infinity) + weight;
            const improved = tentativeG < (gScore.get(neighbor) ?? Infinity);
            if (improved) {
                gScore.set(neighbor, tentativeG);
                fScore.set(neighbor, tentativeG + h(neighbor));
                predecessor.set(neighbor, current);
                // An admissible but inconsistent heuristic may reopen a closed vertex.
                if (closed.has(neighbor)) closed.delete(neighbor);
                open.add(neighbor);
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
            }
            yield buildFrame(
                `Relaxing edge ${current} → ${neighbor} (weight ${weight}), new g-score ${gScore.get(neighbor)}.`,
                3,
            );
            step += 1;
        }

        if (node) {
            node.state = "sorted";
        }
        yield buildFrame(
            `${current} closed with final g-score ${gScore.get(current)}, continuing search.`,
            4,
        );
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `${target} is unreachable from ${start} after expanding ${expandedCount} vertices.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { settled: expandedCount, visits: expandedCount, distance: Infinity },
    };
}

/** The A* module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Like Dijkstra, but order the frontier by estimated total cost: distance so far plus a heuristic estimate to the goal. A good heuristic focuses the search toward the target.",
        invariants: [
            "The g score is the best known cost from the start to each vertex.",
            "With an admissible heuristic, f = g + h never overestimates the true cost through a vertex.",
        ],
        correctness:
            "If the heuristic never overestimates the remaining cost, the first goal extracted from the frontier has the smallest possible total cost, so the path is optimal. Consistency additionally guarantees that a vertex need not be reopened.",
        complexityRationale:
            "Time is O(E log V) with a priority queue in the typical implementation, but a strong heuristic can dramatically reduce explored vertices. Space is O(V) for scores, predecessors, and the frontier.",
        uses: [
            "Pathfinding in games and robotics",
            "Route planning with straight-line distance heuristics",
            "Grid navigation with time or energy costs",
        ],
        references: [
            "Hart, Nilsson, and Raphael, A Formal Basis for the Heuristic Determination of Minimum Cost Paths, 1968",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach",
        ],
        workedExample:
            "On a grid, start at (0,0), goal (2,2), with Manhattan heuristic. From the frontier, the node with smallest g plus Manhattan distance is expanded first, so the search proceeds diagonally toward the goal instead of scanning uniformly outward.",
    },
    id: "a-star",
    name: "A*",
    category: "shortest-path",
    complexity: { time: "O(E log V)", space: "O(V)" },
    // Same graph as Dijkstra so the heuristic's steering effect is visible.
    defaultInput: {
        graph: {
            A: [
                ["B", 4],
                ["C", 2],
            ],
            B: [
                ["D", 5],
                ["E", 3],
            ],
            C: [
                ["B", 1],
                ["D", 8],
            ],
            D: [
                ["E", 2],
                ["F", 6],
            ],
            E: [["F", 1]],
            F: [],
        },
        start: "A",
        target: "F",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "g[s] ← 0, f[s] ← h(s), open ← {s}",
        "pop u from open with smallest f-score",
        "if u is target: reconstruct path via predecessors",
        "for each edge u→v: if g[u]+w < g[v], update g[v], f[v] ← g[v]+h(v)",
        "close u, repeat until open is empty",
        "done: shortest path to t or unreachable",
    ],
};

export default module;
