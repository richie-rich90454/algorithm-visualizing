/**
 * yen-bellman-ford.ts – Bellman-Ford with Yen's Improvement
 *
 * Plain Bellman-Ford relaxes every edge V-1 times in arbitrary order. Yen's
 * improvement first builds a shortest path tree using nonnegative surrogate
 * weights max(0, w), ranks every vertex by its position in that tree, and then
 * relaxes edges in nondecreasing rank of their tail. Shortest paths tend to
 * follow the tree order, so the distances converge in far fewer passes while
 * negative edges are still handled exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V·E) worst case, usually far fewer passes
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes show the current distance estimate.
 *   - The edge being relaxed is YELLOW (comparing).
 *   - Vertices whose estimate just improved are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The surrogate tree uses only nonnegative weights, so Dijkstra is valid.
 *   - Reordering edges never changes Bellman-Ford's correctness.
 *   - A pass with no update proves all distances are final.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

interface YenInput {
    graph?: Record<string, Array<[string, number]>>;
    start?: string;
}

/** The Yen-improved Bellman-Ford generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as YenInput | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 4],
            ["C", 2],
        ],
        B: [
            ["D", 5],
            ["E", -2],
        ],
        C: [
            ["B", -1],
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
    const vertices = Object.keys(graph);
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);
    const edgeList: Array<[string, string, number]> = [];
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const [v, weight] of neighbors) edgeList.push([u, v, weight]);
    }

    const dist = new Map<string, number>();
    for (const vertex of vertices) dist.set(vertex, Number.POSITIVE_INFINITY);
    dist.set(start, 0);

    let step = 0;
    let pass = 0;
    let activeEdge: string | null = null;
    let improved: string | null = null;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => {
            const name = String(node.value);
            const value = dist.get(name) ?? Number.POSITIVE_INFINITY;
            return {
                ...node,
                label: `${name}:${value === Number.POSITIVE_INFINITY ? "∞" : value}`,
                state:
                    name === improved
                        ? "active"
                        : value < Number.POSITIVE_INFINITY
                          ? "visited"
                          : "unvisited",
            };
        });
        const visualEdges: VisualEdge[] = edges.map((edge) => ({
            ...edge,
            state: edge.id === activeEdge ? "comparing" : "idle",
        }));
        return {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                pass,
                distances: vertices
                    .map((vertex) => {
                        const value = dist.get(vertex) ?? Number.POSITIVE_INFINITY;
                        return `${vertex}:${value === Number.POSITIVE_INFINITY ? "∞" : value}`;
                    })
                    .join(","),
                ...extra,
            },
        };
    };

    yield frame(`Distances initialized: ${start} = 0, all others ∞.`, 0);
    step += 1;

    // Surrogate Dijkstra with max(0, w) weights to rank vertices.
    const surrogate = new Map<string, number>();
    for (const vertex of vertices) surrogate.set(vertex, Number.POSITIVE_INFINITY);
    surrogate.set(start, 0);
    const done = new Set<string>();
    for (let round = 0; round < vertices.length; round += 1) {
        let best: string | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const vertex of vertices) {
            if (done.has(vertex)) continue;
            const value = surrogate.get(vertex) ?? Number.POSITIVE_INFINITY;
            if (value < bestDistance) {
                bestDistance = value;
                best = vertex;
            }
        }
        if (best === null) break;
        done.add(best);
        for (const [next, weight] of graph[best] ?? []) {
            const candidate = bestDistance + Math.max(0, weight);
            if (candidate < (surrogate.get(next) ?? Number.POSITIVE_INFINITY)) {
                surrogate.set(next, candidate);
            }
        }
    }

    yield frame(
        `Surrogate shortest path tree: ${vertices.map((vertex) => `${vertex}=${surrogate.get(vertex) ?? "∞"}`).join(", ")}.`,
        1,
    );
    step += 1;

    const rank = new Map<string, number>();
    [...vertices]
        .sort((a, b) => {
            const da = surrogate.get(a) ?? Number.POSITIVE_INFINITY;
            const db = surrogate.get(b) ?? Number.POSITIVE_INFINITY;
            return da - db || vertices.indexOf(a) - vertices.indexOf(b);
        })
        .forEach((vertex, index) => rank.set(vertex, index));

    const ordered = edgeList
        .map((edge, index) => ({ edge, index }))
        .sort((a, b) => {
            const ra = rank.get(a.edge[0]) ?? 0;
            const rb = rank.get(b.edge[0]) ?? 0;
            return ra - rb || a.index - b.index;
        })
        .map((entry) => entry.edge);

    yield frame(
        `Edge order follows the tree ranks: [${ordered.map(([u, v]) => `${u}→${v}`).join(", ")}].`,
        2,
    );
    step += 1;

    for (pass = 0; pass < Math.max(1, vertices.length - 1); pass += 1) {
        yield frame(`Pass ${pass + 1} over the ordered edges.`, 3);
        step += 1;
        let updates = 0;
        for (const [u, v, weight] of ordered) {
            activeEdge = `edge-${u}-${v}`;
            const candidate = (dist.get(u) ?? Number.POSITIVE_INFINITY) + weight;
            if (candidate < (dist.get(v) ?? Number.POSITIVE_INFINITY)) {
                dist.set(v, candidate);
                improved = v;
                updates += 1;
                yield frame(`Relaxed ${u} → ${v}: new distance ${candidate}.`, 4, {
                    updates,
                });
                step += 1;
            }
        }
        activeEdge = null;
        improved = null;
        if (updates === 0) {
            yield frame(`Pass ${pass + 1} made no update, so every distance is final.`, 5);
            step += 1;
            break;
        }
    }

    yield frame(
        `Done – shortest distances from ${start}: ${vertices.map((vertex) => `${vertex}=${dist.get(vertex)}`).join(", ")}.`,
        6,
    );
}

/** The Yen-improved Bellman-Ford module, registered with the engine. */
const module: AlgorithmModule = {
    id: "yen-bellman-ford",
    name: "Bellman-Ford with Yen's Improvement",
    category: "shortest-path",
    complexity: { time: "O(V·E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 4],
                ["C", 2],
            ],
            B: [
                ["D", 5],
                ["E", -2],
            ],
            C: [
                ["B", -1],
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
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize d[s] ← 0 and d[v] ← ∞ for every other vertex",
        "build a shortest path tree using surrogate weights max(0, w)",
        "order edges by the tree rank of their tail vertex",
        "for up to V-1 passes over that order",
        "  relax each edge u→v: if d[u] + w < d[v], update d[v]",
        "  stop early when a pass makes no update",
        "done: d holds shortest distances (or a negative cycle remains)",
    ],
    education: {
        intuition:
            "Bellman-Ford is correct for any edge order, but a good order lets information travel along shortest paths quickly. Yen's idea is to guess the shape of those paths with a cheap nonnegative relaxation, derive a vertex order from the guess, and then run the exact algorithm in that order. Negative edges are still relaxed exactly; only the sequence changes.",
        invariants: [
            "After pass k, every shortest path with at most k edges is represented in d.",
            "The surrogate tree uses max(0, w), so Dijkstra's nonnegative assumption holds.",
            "Reordering edges preserves the set of relaxations Bellman-Ford performs.",
        ],
        correctness:
            "Bellman-Ford's invariant does not depend on edge order: each pass relaxes every edge once, so any shortest path with at most k edges is captured after k passes. Yen's order is a permutation of the same edges, so the invariant and the V-1 pass bound still hold. If a pass makes no update, no edge can improve any distance, which is the fixed-point condition for shortest paths.",
        complexityRationale:
            "The surrogate Dijkstra costs O(V²) with the simple scan and the sort costs O(E log E). The exact phase still has at most V-1 passes of E relaxations, O(V·E) worst case, but the tree order typically reduces the number of productive passes. Distance, rank, and adjacency tables use O(V + E) space.",
        uses: [
            "Routing protocols that must tolerate negative edge costs",
            "Currency arbitrage detection with exchange-rate graphs",
            "Constraint graphs where potentials can be negative",
        ],
        references: [
            "Bellman, On a Routing Problem, Quarterly of Applied Mathematics 1958",
            "Yen, An Algorithm for Finding Shortest Routes from All Source Nodes to a Given Destination in General Networks, 1970",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 24",
        ],
        workedExample:
            "From A, the surrogate tree ranks A first, then C and B, then E and F, then D. Relaxing in that order lets the negative edge C→B = -1 and B→E = -2 take effect in the first pass, so the exact distances A=0, B=1, C=2, D=6, E=-1, F=0 appear almost immediately instead of after many arbitrary-order passes.",
    },
};

export default module;
