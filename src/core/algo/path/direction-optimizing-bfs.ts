/**
 * direction-optimizing-bfs.ts – Direction-Optimizing Breadth-First Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Plain (top-down) BFS expands the frontier by scanning the outgoing edges of
 * its vertices. That is wasteful once the frontier grows large and most edges
 * lead to already-visited vertices. Direction-optimizing BFS switches to a
 * bottom-up step instead: scan the unvisited vertices and keep the ones that
 * have at least one visited predecessor. The step cost becomes proportional to
 * the unvisited set rather than the frontier's edge count. The search flips
 * back to top-down as the frontier shrinks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) – each edge is examined a constant number of times per step
 *   Space: O(V) for distances and the frontier
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Frontier vertices are YELLOW (comparing), visited ones GREEN (sorted).
 *   - Unvisited vertices are GRAY (unvisited).
 *   - Edges from the frontier to newly discovered vertices are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The output distances are identical to plain BFS.
 *   - Bottom-up steps examine every unvisited vertex but only one bit per neighbor.
 *   - The switch threshold trades frontier work against unvisited work.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface BfsInput {
    graph?: Record<string, string[]>;
    start?: string;
    alpha?: number;
}

/**
 * The direction-optimizing BFS generator.
 *
 * @param input `{ graph, start, alpha }` – adjacency list, source, and the
 *        switch divisor (bottom-up when frontier · alpha ≥ unvisited).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BfsInput | null) ?? {};
    const graph: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "D", "E", "F", "G"],
        B: ["H", "I"],
        C: ["J"],
        D: ["K"],
        E: ["L"],
        F: ["M"],
        G: ["N"],
    };
    const start = task.start ?? "A";
    const alpha = Math.max(1, task.alpha ?? 4);

    const vertices = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((neighbors) => neighbors),
        ]),
    ];
    const incoming = new Map<string, string[]>();
    for (const vertex of vertices) {
        incoming.set(vertex, []);
    }
    for (const [source, neighbors] of Object.entries(graph)) {
        for (const target of neighbors) {
            incoming.get(target)?.push(source);
        }
    }

    const dist = new Map<string, number>();
    if (vertices.includes(start)) {
        dist.set(start, 0);
    }
    let frontier: string[] = vertices.includes(start) ? [start] : [];
    let level = 0;
    let step = 0;

    const entities = (current: string[], discovered: Set<string>): VisualEntity[] =>
        vertices.map((label) => ({
            id: `node-${label}`,
            type: "node" as const,
            label: dist.has(label) ? `${label} d=${dist.get(label)}` : label,
            value: label,
            state: (current.includes(label)
                ? "comparing"
                : dist.has(label)
                  ? "sorted"
                  : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                label,
                distance: dist.get(label) ?? -1,
                discovered: discovered.has(label),
            },
        }));

    const edges = (active: Set<string>): VisualEdge[] =>
        Object.entries(graph).flatMap(([source, neighbors]) =>
            neighbors.map((target) => ({
                id: `edge-${source}-${target}`,
                sourceId: `node-${source}`,
                targetId: `node-${target}`,
                label: "",
                state: (active.has(`${source}-${target}`)
                    ? "active"
                    : "idle") as EntityState,
                directed: true,
            })),
        );

    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
        active: Set<string> = new Set(),
        discovered: Set<string> = new Set(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: entities(frontier, discovered),
        edges: edges(active),
        description,
        codeLineNumber,
        layout: "graph",
        meta: { level, frontier: frontier.length, visited: dist.size, ...extra },
    });

    yield snap(`Start BFS at ${start}; the frontier holds one vertex.`, 0);
    step += 1;

    yield snap("Entering the level loop; each pass processes one frontier.", 1);
    step += 1;

    while (frontier.length > 0) {
        const unvisited = vertices.filter((vertex) => !dist.has(vertex));
        const useBottomUp = frontier.length * alpha >= unvisited.length;

        yield snap(
            `Level ${level}: frontier ${frontier.length}, unvisited ${unvisited.length} – choosing ${useBottomUp ? "bottom-up" : "top-down"}.`,
            useBottomUp ? 3 : 2,
            { mode: useBottomUp ? "bottom-up" : "top-down" },
        );
        step += 1;

        const next: string[] = [];
        const active = new Set<string>();
        if (useBottomUp) {
            // Snapshot the visited set: vertices found in this same scan belong
            // to the next level and must not chain into further discoveries.
            const previouslyVisited = new Set(dist.keys());
            for (const vertex of unvisited) {
                const parent = (incoming.get(vertex) ?? []).find((source) =>
                    previouslyVisited.has(source),
                );
                if (parent !== undefined) {
                    dist.set(vertex, level + 1);
                    next.push(vertex);
                    active.add(`${parent}-${vertex}`);
                }
            }
        } else {
            for (const vertex of frontier) {
                for (const neighbor of graph[vertex] ?? []) {
                    if (!dist.has(neighbor)) {
                        dist.set(neighbor, level + 1);
                        next.push(neighbor);
                        active.add(`${vertex}-${neighbor}`);
                    }
                }
            }
        }

        yield snap(
            `${useBottomUp ? "Bottom-up scan" : "Top-down expansion"} discovered ${next.length} vertices at distance ${level + 1}.`,
            4,
            { mode: useBottomUp ? "bottom-up" : "top-down", discovered: next.length },
            active,
            new Set(next),
        );
        step += 1;

        frontier = next;
        level += 1;
        yield snap(`Level ${level} complete; advancing the frontier.`, 5);
        step += 1;
    }

    const distances: Record<string, number> = Object.fromEntries(dist);
    yield {
        stepNumber: step,
        entities: entities([], new Set()),
        edges: edges(new Set()),
        description: `Done: BFS distances from ${start} are ${vertices.map((v) => `${v}=${dist.get(v) ?? "∞"}`).join(", ")}.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { level, visited: dist.size, distances },
    };
}

/** The direction-optimizing BFS module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "BFS has two ways to expand a level. Top-down chases the outgoing edges of the frontier; bottom-up looks at every unvisited vertex and asks whether any neighbor is already visited. When the frontier is big, bottom-up wins because most frontier edges are wasted; when it is small, top-down wins. Switching on the ratio keeps the total work near O(V + E).",
        invariants: [
            "Every vertex in the frontier has distance equal to the current level.",
            "Every visited vertex has its final BFS distance.",
            "A vertex enters the frontier at most once.",
        ],
        correctness:
            "Both directions discover exactly the unvisited vertices adjacent to the current frontier, so the distance labels are the same as plain BFS. Top-down tests each outgoing edge; bottom-up tests each unvisited vertex against its incoming edges and accepts it when any predecessor is visited. By induction over levels, the labels equal shortest-path distances in an unweighted graph.",
        complexityRationale:
            "Each level examines every edge at most once in the top-down step or every unvisited vertex's incoming edges in the bottom-up step. Across the levels a vertex is unvisited once per bottom-up step it participates in, and the switch heuristic bounds the wasted work, giving O(V + E). Distances and the frontier need O(V) space.",
        uses: [
            "Large-scale graph traversal on multicore and GPU machines",
            "Social-network and web-graph reachability",
            "Shortest-hop routing in unweighted networks",
        ],
        references: [
            "Beamer, Asanovic, and Patterson, Direction-Optimizing Breadth-First Search, 2012",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 22",
        ],
        workedExample:
            "From A the default graph reaches B through G at level 1. The frontier of six vertices is comparable to the seven remaining vertices, so level 2 runs bottom-up and discovers H through N by checking one predecessor each. The queue empties and every vertex has distance 0, 1, or 2.",
    },
    id: "direction-optimizing-bfs",
    name: "Direction-Optimizing BFS",
    category: "shortest-path",
    complexity: { time: "O(V + E)", space: "O(V)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D", "E", "F", "G"],
            B: ["H", "I"],
            C: ["J"],
            D: ["K"],
            E: ["L"],
            F: ["M"],
            G: ["N"],
        },
        start: "A",
        alpha: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize visited ← {s}, frontier ← {s}, level ← 0",
        "while the frontier is not empty:",
        "    if the frontier is small: run top-down BFS over outgoing edges",
        "    else: run bottom-up BFS, scanning unvisited vertices for a visited neighbor",
        "    the new frontier is every vertex discovered at level + 1",
        "    increment the level and repeat",
        "done: report each vertex's BFS distance from s",
    ],
};

export default module;
