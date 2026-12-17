/**
 * cluster-vertex-deletion.ts - Cluster Vertex Deletion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cluster graph is a disjoint union of cliques, equivalently a graph with no
 * induced path on three vertices. Cluster vertex deletion asks for the fewest
 * vertices to remove so the rest is a cluster graph. The exact search finds an
 * induced path u-v-w and branches on deleting u, v, or w, because every
 * solution must delete at least one of them. Iterative deepening on the
 * deletion budget returns the minimum as soon as a branch succeeds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^k * (V + E)) for a budget k, exponential in the answer
 *   Space: O(V + E) for the recursion and memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Deleted vertices are RED (error).
 *   - Remaining vertices are BLUE (visited).
 *   - The vertex of the current branch is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A graph is a cluster graph exactly when it has no induced P3.
 *   - The budget decreases by one on every branch.
 *   - A failed state is cached, so it is explored at most once per budget.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: Array<string | number>;
    edges?: Array<[string | number, string | number]>;
}

const DEFAULT_VERTICES = [0, 1, 2, 3, 4];
const DEFAULT_EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
];

interface Event {
    line: number;
    description: string;
    deleted: string[];
    remaining: string[];
    budget: number;
    extra: Record<string, MetaValue>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = [
        ...new Set((task.vertices ?? DEFAULT_VERTICES).map((value) => String(value))),
    ];
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    const adjacency = new Map<string, Set<string>>(vertices.map((vertex) => [vertex, new Set()]));
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) {
            continue;
        }
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push([u, v]);
        adjacency.get(u)?.add(v);
        adjacency.get(v)?.add(u);
    }

    const events: Event[] = [];
    const record = (
        line: number,
        description: string,
        deleted: string[],
        remaining: string[],
        budget: number,
        extra: Record<string, MetaValue> = {},
    ): void => {
        events.push({
            line,
            description,
            deleted: [...deleted],
            remaining: [...remaining],
            budget,
            extra,
        });
    };

    record(
        0,
        `Read the graph: ${vertices.length} vertices and ${edges.length} edges.`,
        [],
        vertices,
        0,
        {
            vertices: vertices.length,
            edges: edges.length,
        },
    );

    const inducedPath = (remaining: Set<string>): [string, string, string] | null => {
        for (const middle of vertices) {
            if (!remaining.has(middle)) {
                continue;
            }
            const neighbors = [...(adjacency.get(middle) ?? [])].filter((vertex) =>
                remaining.has(vertex),
            );
            for (let i = 0; i < neighbors.length; i += 1) {
                for (let j = i + 1; j < neighbors.length; j += 1) {
                    const left = neighbors[i] as string;
                    const right = neighbors[j] as string;
                    if (!adjacency.get(left)?.has(right)) {
                        return [left, middle, right];
                    }
                }
            }
        }
        return null;
    };

    let best = -1;
    let bestDeleted: string[] = [];

    for (let budget = 0; budget <= vertices.length; budget += 1) {
        record(4, `Try a deletion budget of ${budget}.`, [], vertices, budget);
        const failed = new Set<string>();
        const key = (remaining: Set<string>): string => [...remaining].sort().join(",");

        const solve = (remaining: Set<string>, left: number, deleted: string[]): boolean => {
            const stateKey = `${key(remaining)}#${left}`;
            if (failed.has(stateKey)) {
                return false;
            }
            const path = inducedPath(remaining);
            if (!path) {
                record(
                    4,
                    `No induced path remains; the remaining vertices form a cluster graph.`,
                    deleted,
                    [...remaining],
                    left,
                );
                return true;
            }
            record(
                1,
                `Found the induced path ${path[0]}-${path[1]}-${path[2]}, so this is not a cluster graph.`,
                deleted,
                [...remaining],
                left,
                {
                    path: path.join("-"),
                },
            );
            if (left === 0) {
                record(
                    4,
                    `The budget is exhausted; this branch fails.`,
                    deleted,
                    [...remaining],
                    left,
                );
                failed.add(stateKey);
                return false;
            }
            for (const vertex of path) {
                record(
                    2,
                    `Any solution deletes ${path[0]}, ${path[1]}, or ${path[2]}; try deleting ${vertex}.`,
                    deleted,
                    [...remaining],
                    left,
                    {
                        branch: vertex,
                    },
                );
                const next = new Set(remaining);
                next.delete(vertex);
                record(
                    3,
                    `Recurse on the graph without ${vertex} using budget ${left - 1}.`,
                    [...deleted, vertex],
                    [...next],
                    left - 1,
                    {
                        branch: vertex,
                    },
                );
                if (solve(next, left - 1, [...deleted, vertex])) {
                    return true;
                }
            }
            failed.add(stateKey);
            return false;
        };

        if (solve(new Set(vertices), budget, [])) {
            best = budget;
            break;
        }
    }

    const last = events[events.length - 1];
    bestDeleted = last ? last.deleted : [];
    record(
        5,
        `The minimum cluster vertex deletion has size ${best}.`,
        bestDeleted,
        vertices,
        best,
        {
            minimum: best,
        },
    );

    let step = 0;
    for (const event of events) {
        const deleted = new Set(event.deleted);
        const remaining = new Set(event.remaining);
        const branch = typeof event.extra.branch === "string" ? event.extra.branch : null;
        const entities: VisualEntity[] = vertices.map((vertex) => {
            let state: EntityState = "unvisited";
            if (deleted.has(vertex)) {
                state = "error";
            } else if (remaining.has(vertex)) {
                state = vertex === branch ? "comparing" : "visited";
            }
            return {
                id: `node-${vertex}`,
                type: "node" as const,
                label: vertex,
                value: vertex,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label: vertex, deleted: deleted.has(vertex) },
            };
        });
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: deleted.has(u) || deleted.has(v) ? "error" : "idle",
            directed: false,
        }));
        const frame: VisualFrame = {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description: event.description,
            codeLineNumber: event.line,
            layout: "graph",
            meta: {
                budget: event.budget,
                deleted: event.deleted.join(","),
                remaining: event.remaining.length,
                ...event.extra,
            },
        };
        yield frame;
    }
}

const module: AlgorithmModule = {
    id: "cluster-vertex-deletion",
    name: "Cluster Vertex Deletion",
    category: "graph",
    complexity: { time: "O(3^k (V + E))", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph",
        "if an induced path u-v-w exists, the graph is not a cluster graph",
        "any solution must delete u, v, or w",
        "recurse on each of the three smaller graphs",
        "a graph with no induced path is a disjoint union of cliques, so increase the budget until some branch succeeds",
        "done: the smallest budget is the answer",
    ],
    education: {
        intuition:
            "Cluster graphs are exactly the graphs made of separate cliques. A graph fails to be one only because of an induced path u-v-w where u and w are not connected. Deleting any one of those three vertices breaks that obstruction, so a search that branches three ways per obstruction is complete. Small budgets are tried first, so the first success is the minimum.",
        invariants: [
            "Every remaining vertex set in the search is obtained by deleting at most the current budget from the input.",
            "A state with no induced P3 is a cluster graph and is accepted immediately.",
            "A state cached as failed has been fully explored for its budget and cannot succeed.",
        ],
        correctness:
            "If the remaining graph has an induced path u-v-w, then in any valid solution the middle vertex v keeps its two non-adjacent neighbors unless at least one of the three is deleted, so branching on those three covers every solution. If no induced path exists the remaining graph is a disjoint union of cliques and the current deletion set is valid. Iterative deepening tries budgets in increasing order, so the first accepted budget is the minimum deletion size.",
        complexityRationale:
            "Each branch removes one vertex and the search depth is the budget k, with at most three children per node, giving O(3^k) nodes. Finding an induced path costs O(V + E) per node and the memo table avoids repeating states. The remaining-vertex set and deleted list take linear space.",
        uses: [
            "Cleaning noisy graphs before clique-based clustering",
            "Parameterized-algorithm teaching for graph modification problems",
            "Detecting near-cluster structure in biological and social networks",
        ],
        references: [
            "H. Hüffner, C. Komusiewicz, and A. Moser, Fixed-parameter algorithms for cluster vertex deletion, Theory of Computing Systems 47 (2010)",
            "M. R. Garey and D. S. Johnson, Computers and Intractability: A Guide to the Theory of NP-Completeness, W. H. Freeman, 1979",
            "R. B. Bapat and S. Pati, Path positivity and infinitely divisible matrices, Linear Algebra and its Applications, 2004",
        ],
        workedExample:
            "On the path 0-1-2-3-4 the induced path 1-2-3 appears because 1 and 3 are not adjacent. Deleting vertex 2 leaves the two edges 0-1 and 3-4, which are separate cliques, so a budget of one succeeds. No budget of zero works because the original path is not a cluster graph.",
    },
};

export default module;
