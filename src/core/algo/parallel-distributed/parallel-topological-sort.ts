/**
 * parallel-topological-sort.ts - Level-Synchronous Parallel Topological Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A topological order lists every vertex of a directed acyclic graph before all
 * of its successors. The level-synchronous version is Kahn's algorithm with a
 * barrier: all vertices whose in-degree has reached zero are processed at once,
 * their outgoing edges are decremented in parallel, and the vertices that drop
 * to zero form the next frontier. The number of rounds is the longest path
 * length, so the depth is the graph's critical path while the total work stays
 * linear. If the frontier empties before every vertex is processed, the graph
 * contains a cycle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) work, O(longest path) depth
 *   Space: O(V + E) for the in-degrees, levels, and order
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are graph nodes; adjacency entries are directed edges.
 *   - The current frontier is yellow, processed vertices are green, and edges
 *     leaving the frontier are highlighted.
 *   - The metadata reports the round, frontier, in-degrees, and levels.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualEdge, VisualFrame } from "@/types";

/** Build node entities colored by processing state. */
function makeNodes(count: number, levels: number[], frontier: Set<number>, indegrees: number[]): VisualEntity[] {
    return Array.from({ length: count }, (_, index) => {
        const level = levels[index] ?? -1;
        let state: EntityState = "unvisited";
        if (frontier.has(index)) state = "comparing";
        else if (level >= 0) state = "visited";
        return {
            id: `node-${index}`,
            type: "node" as const,
            label: String(index),
            value: index,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, level, indegree: indegrees[index] ?? 0 },
        };
    });
}

/** Build directed edges, highlighting those that leave the frontier. */
function makeEdges(adjacency: number[][], frontier: Set<number>): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let from = 0; from < adjacency.length; from += 1) {
        for (const to of adjacency[from] ?? []) {
            if (to >= 0 && to < adjacency.length) {
                edges.push({
                    id: `edge-${from}-${to}`,
                    sourceId: `node-${from}`,
                    targetId: `node-${to}`,
                    label: "",
                    state: frontier.has(from) ? "active" : "idle",
                    directed: true,
                });
            }
        }
    }
    return edges;
}

/** The parallel topological sort generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: number[][] } | null) ?? {};
    const adjacency: number[][] =
        Array.isArray(task.adjacency) && task.adjacency.length > 0
            ? task.adjacency.map((list) => (Array.isArray(list) ? list.filter((n) => Number.isInteger(n)) : []))
            : [[1, 2], [3], [3, 4], [5], [5], [6], []];
    const count = adjacency.length;
    const indegrees: number[] = Array.from({ length: count }, () => 0);
    for (const list of adjacency) {
        for (const to of list) {
            if (to >= 0 && to < count) indegrees[to] = (indegrees[to] ?? 0) + 1;
        }
    }
    const levels: number[] = Array.from({ length: count }, () => -1);
    const order: number[] = [];
    let frontier = new Set<number>();
    for (let i = 0; i < count; i += 1) {
        if ((indegrees[i] ?? 0) === 0) {
            frontier.add(i);
            levels[i] = 0;
        }
    }
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
        stateFrontier: Set<number> = frontier,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(count, levels, stateFrontier, indegrees),
        edges: makeEdges(adjacency, stateFrontier),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            vertices: count,
            frontier: [...stateFrontier],
            indegrees: [...indegrees],
            levels: [...levels],
            order: [...order],
            ...meta,
        },
    });

    yield frame(`Computed in-degrees ${indegrees.join(", ")} for ${count} vertices.`, 0, { phase: "degrees" });
    step += 1;
    yield frame(`In-degree zero vertices ${[...frontier].join(", ")} form the first frontier.`, 1, { phase: "frontier" });
    step += 1;
    yield frame("Starting the level-synchronous rounds.", 2, { phase: "loop", round: 0 });
    step += 1;

    let round = 0;
    while (frontier.size > 0) {
        const current = [...frontier].sort((a, b) => a - b);
        for (const vertex of current) order.push(vertex);
        yield frame(`Round ${round}: processed frontier {${current.join(", ")}} in parallel.`, 3, {
            phase: "process",
            round,
            processed: current,
        });
        step += 1;

        const next = new Set<number>();
        for (const vertex of current) {
            for (const neighbor of adjacency[vertex] ?? []) {
                if (neighbor < 0 || neighbor >= count) continue;
                indegrees[neighbor] = (indegrees[neighbor] ?? 0) - 1;
                if ((indegrees[neighbor] ?? 0) === 0) {
                    next.add(neighbor);
                    levels[neighbor] = round + 1;
                }
            }
        }
        frontier = next;
        yield frame(
            next.size > 0
                ? `Round ${round}: in-degrees updated; frontier {${[...next].sort((a, b) => a - b).join(", ")}} is ready.`
                : `Round ${round}: no vertex dropped to zero, so the frontier is empty.`,
            4,
            { phase: "relax", round, next: [...next] },
        );
        step += 1;
        round += 1;
    }

    const cyclic = order.length !== count;
    yield frame(
        cyclic
            ? `Done: only ${order.length} of ${count} vertices were ordered, so a cycle exists.`
            : `Done: ${order.join(" -> ")} is a topological order in ${round} round(s).`,
        5,
        { phase: "done", cyclic, order },
    );
}

/** The parallel topological sort module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A vertex may only be scheduled after everything that points to it. Count the incoming edges, and anything with a count of zero is free to go. Once a whole layer of free vertices is emitted, subtract one from each of their successors; any successor that reaches zero joins the next layer. Doing a layer at a time is exactly what lets the work run in parallel.",
        invariants: [
            "Every vertex in the frontier has in-degree zero with respect to the unprocessed graph.",
            "All vertices already appended to the order precede their successors in the order.",
            "The level of a vertex is one more than the maximum level of its predecessors.",
        ],
        correctness:
            "When a vertex enters the frontier, every one of its predecessors has already been processed, so appending it keeps the order topological. Conversely, if a cycle remains, its vertices keep at least one unprocessed predecessor each, so no member ever reaches in-degree zero and the frontier empties early. Therefore the order covers all vertices exactly when the graph is acyclic, and the level assignment is the longest-path distance from a source.",
        complexityRationale:
            "Each vertex is appended once and each edge is decremented once, so the total work is O(V + E). Rounds equal the longest path length because a vertex can only appear after all of its predecessors, and the frontier sets and level arrays use O(V + E) space including the adjacency.",
        uses: [
            "Build system and package dependency ordering",
            "Task scheduling in dataflow and workflow engines",
            "Detecting cycles in module or resource graphs",
        ],
        references: [
            "Kahn, Topological Sorting of Large Networks, Communications of the ACM, 1962",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Section 22.4",
        ],
        workedExample:
            "For the edges 0->1, 0->2, 1->3, 2->3, 3->5, 2->4, 4->5, 5->6, vertices 0 is the only source. Round one emits 0 and frees 1 and 2. Round two emits both 1 and 2 in parallel, freeing 3 and 4. Round three emits 3 and 4, then 5, then 6. The order 0,1,2,3,4,5,6 respects every edge and the depth is six rounds.",
    },
    id: "parallel-topological-sort",
    name: "Parallel Topological Sort",
    category: "parallel-distributed",
    complexity: { time: "O(V + E) work, O(longest path) depth", space: "O(V + E)" },
    defaultInput: { adjacency: [[1, 2], [3], [3, 4], [5], [5], [6], []] },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the in-degree of every vertex",
        "put every vertex with in-degree zero in the first frontier",
        "while the frontier is not empty",
        "process every frontier vertex in parallel and append it to the order",
        "decrement the in-degree of each outgoing neighbor, moving zeros to the next frontier",
        "done: if every vertex was processed the order is topological, else a cycle exists",
    ],
};

export default module;
