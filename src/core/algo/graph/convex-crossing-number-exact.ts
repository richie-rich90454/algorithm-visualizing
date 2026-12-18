/**
 * convex-crossing-number-exact.ts - Minimum Crossings in a Circular Drawing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Place every vertex on a circle in some order and draw each edge as a
 * straight chord. Two chords cross exactly when their four endpoints
 * alternate around the circle. The convex crossing number is the minimum
 * number of crossing pairs over all circular orders.
 *
 * The search fixes one vertex to remove rotational symmetry, then grows the
 * order one vertex at a time. A partial order already determines the crossings
 * among edges whose endpoints are all placed, and adding vertices can never
 * remove a crossing, so that count is a valid lower bound. Branches whose
 * bound cannot beat the best complete order found so far are pruned.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n-1)! * m^2) in the worst case, much less with pruning
 *   Space: O(n + m) for the order, edges, and recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices already placed are GREEN (visited).
 *   - The vertex being placed is YELLOW (comparing).
 *   - The final best order is drawn with CYAN edges (path).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    ids?: unknown;
    edges?: unknown;
}

const DEFAULT_IDS = ["0", "1", "2", "3", "4", "5"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["0", "3"],
    ["0", "4"],
    ["0", "5"],
    ["1", "3"],
    ["1", "4"],
    ["1", "5"],
    ["2", "3"],
    ["2", "4"],
    ["2", "5"],
];

function readPairs(raw: unknown): Array<[string, string]> {
    if (!Array.isArray(raw)) {
        return [];
    }
    const pairs: Array<[string, string]> = [];
    for (const item of raw) {
        if (
            Array.isArray(item) &&
            typeof item[0] === "string" &&
            typeof item[1] === "string" &&
            item[0] !== item[1]
        ) {
            pairs.push([item[0], item[1]]);
        }
    }
    return pairs;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const pairs = Array.isArray(task.edges) ? readPairs(task.edges) : DEFAULT_EDGES;
    const rawIds = Array.isArray(task.ids)
        ? task.ids.filter((id): id is string => typeof id === "string")
        : [];
    const ids = [
        ...new Set([...rawIds, ...(rawIds.length === 0 ? DEFAULT_IDS : []), ...pairs.flat()]),
    ];
    const n = ids.length;
    const index = new Map(ids.map((id, i) => [id, i]));

    const edgePairs: Array<[number, number]> = [];
    const seen = new Set<string>();
    const simple: Record<string, string[]> = {};
    for (const id of ids) {
        simple[id] = [];
    }
    for (const [a, b] of pairs) {
        const u = index.get(a);
        const v = index.get(b);
        if (u === undefined || v === undefined || u === v) {
            continue;
        }
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edgePairs.push([Math.min(u, v), Math.max(u, v)]);
        simple[a]?.push(b);
        simple[b]?.push(a);
    }

    const nodes = makeGraphNodes(ids);
    const edges = makeGraphEdges(simple);
    for (const edge of edges) {
        edge.directed = false;
    }

    const between = (p: number, a: number, b: number, size: number): boolean => {
        const offset = (((p - a) % size) + size) % size;
        const span = (((b - a) % size) + size) % size;
        return offset > 0 && offset < span;
    };

    /** Crossings among edges whose endpoints all lie in positions 0..size-1. */
    const countCrossings = (order: number[], size: number): number => {
        const position = new Array<number>(n).fill(-1);
        order.forEach((vertex, p) => {
            position[vertex] = p;
        });
        let crossings = 0;
        for (let i = 0; i < edgePairs.length; i += 1) {
            const [u, v] = edgePairs[i] as [number, number];
            if (position[u] < 0 || position[v] < 0) {
                continue;
            }
            for (let j = i + 1; j < edgePairs.length; j += 1) {
                const [x, y] = edgePairs[j] as [number, number];
                if (position[x] < 0 || position[y] < 0) {
                    continue;
                }
                if (u === x || u === y || v === x || v === y) {
                    continue;
                }
                const a = position[u] as number;
                const b = position[v] as number;
                const c = position[x] as number;
                const d = position[y] as number;
                if (between(c, a, b, size) !== between(d, a, b, size)) {
                    crossings += 1;
                }
            }
        }
        return crossings;
    };

    const order: number[] = [0];
    const used = new Array<boolean>(n).fill(false);
    used[0] = true;
    let best = Number.POSITIVE_INFINITY;
    let bestOrder: number[] = [];
    let step = 0;
    let frameBudget = 150;
    const frames: VisualFrame[] = [];

    const snap = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
        finalOrder: number[] | null = null,
    ): VisualFrame | null => {
        if (frameBudget <= 0) {
            return null;
        }
        frameBudget -= 1;
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => {
                let state: EntityState = used[i] ? "visited" : "unvisited";
                if (order.length > 0 && order[order.length - 1] === i) {
                    state = "comparing";
                }
                if (finalOrder !== null && finalOrder.includes(i)) {
                    state = "path";
                }
                return { ...node, state };
            }),
            edges: edges.map((edge) => {
                const u = index.get(edge.sourceId.replace("node-", "")) ?? 0;
                const v = index.get(edge.targetId.replace("node-", "")) ?? 0;
                const placed = used[u] && used[v];
                const onBest =
                    finalOrder !== null && finalOrder.includes(u) && finalOrder.includes(v);
                return { ...edge, state: onBest ? "path" : placed ? "active" : "idle" };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                order: order.map((i) => ids[i] as string),
                best: Number.isFinite(best) ? best : -1,
                bestOrder: bestOrder.map((i) => ids[i] as string),
                ...extra,
            },
        };
    };
    const push = (frame: VisualFrame | null): void => {
        if (frame) {
            frames.push(frame);
        }
    };

    push(
        snap(0, `Read ${n} vertex/vertices and ${edgePairs.length} unique undirected edge(s).`, {
            vertices: n,
            edges: edgePairs.length,
        }),
    );
    push(
        snap(1, `Fix ${ids[0]} at position 0: rotations of the circle describe the same drawing.`),
    );

    const MAX_VERTICES = 8;
    if (n > MAX_VERTICES) {
        frames.push({
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node, state: "unvisited" as EntityState })),
            edges: edges.map((edge) => ({ ...edge, state: "idle" as EntityState })),
            description: `Input has ${n} vertices; the exact circular-order search is capped at ${MAX_VERTICES}, so the crossing number is undecided.`,
            codeLineNumber: 6,
            layout: "graph",
            meta: { crossings: null, bestOrder: [], capped: true },
        });
        for (const frame of frames) {
            yield frame;
        }
        return;
    }

    const place = (): void => {
        const size = order.length;
        if (size === n) {
            const crossings = countCrossings(order, n);
            if (crossings < best) {
                best = crossings;
                bestOrder = [...order];
                push(
                    snap(
                        5,
                        `Complete order ${order.map((i) => ids[i]).join(" → ")} has ${crossings} crossing(s), a new best.`,
                        { crossings },
                    ),
                );
            }
            return;
        }

        for (let vertex = 0; vertex < n; vertex += 1) {
            if (used[vertex]) {
                continue;
            }
            order.push(vertex);
            used[vertex] = true;
            push(
                snap(
                    2,
                    `Place ${ids[vertex]} at position ${order.length - 1} of the circular order.`,
                ),
            );
            const bound = countCrossings(order, order.length);
            push(
                snap(
                    3,
                    `Edges fully inside the partial order already force ${bound} crossing(s).`,
                    { bound },
                ),
            );
            const canImprove = bound < best;
            push(
                snap(
                    4,
                    canImprove
                        ? `Bound ${bound} is below the best ${Number.isFinite(best) ? best : "none"}; keep exploring.`
                        : `Bound ${bound} cannot beat the best ${best}; prune this branch.`,
                    { bound, pruned: !canImprove },
                ),
            );
            if (canImprove) {
                place();
            }
            used[vertex] = false;
            order.pop();
        }
    };

    place();

    frames.push({
        stepNumber: step++,
        entities: nodes.map((node, i) => ({
            ...node,
            state: (bestOrder.includes(i) ? "path" : "unvisited") as EntityState,
        })),
        edges: edges.map((edge) => ({ ...edge, state: "path" as EntityState })),
        description: `Done: the best circular order ${bestOrder.map((i) => ids[i]).join(" → ")} has ${best} crossing(s).`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            crossings: best,
            bestOrder: bestOrder.map((i) => ids[i] as string),
        },
    });

    for (const frame of frames) {
        yield frame;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Put the vertices on a circle and connect edges by straight chords. Two chords cross when their endpoints interleave, and the goal is an order of the vertices that minimizes how many pairs interleave. Every order of the remaining vertices is tried, but once a partial order already forces more crossings than the best complete order, nothing below it can win, so the branch is cut.",
        invariants: [
            "The relative circular order of placed vertices never changes as the search continues.",
            "A crossing between two edges with all endpoints placed is permanent: later vertices cannot separate them.",
            "The partial crossing count is therefore a lower bound for every completion of the branch.",
        ],
        correctness:
            "The search fixes one vertex only, which removes rotations without removing any circular order. It then tries every permutation of the remaining vertices, so every circular order is reached. At a complete order the crossing count is exact. Pruning is safe because the crossing count of a partial order is monotone: adding vertices only adds edges and cannot uncross two chords whose endpoints are already placed. Hence a pruned branch cannot contain an order better than the incumbent, and the minimum over the explored leaves equals the true convex crossing number.",
        complexityRationale:
            "There are (n-1)! circular orders after fixing one vertex. Evaluating a partial order scans every pair of edges with placed endpoints, at most m^2 pairs, so the worst case is O((n-1)! * m^2). The recursion stores the order, the used flags, and the edge list, all linear in n plus m.",
        uses: [
            "Circular graph drawing and genome visualization",
            "Comparing layouts of interconnection networks on a ring",
            "Estimating how far a graph is from outerplanarity",
            "Teaching branch-and-bound on a combinatorial ordering problem",
        ],
        references: [
            "M. R. Garey and D. S. Johnson, Crossing number is NP-complete, 1983",
            "F. Shahrokhi, O. Sykora, L. A. Szekely, and I. Vrto, The book crossing number of a graph, 1996",
            "G. Di Battista, P. Eades, R. Tamassia, and I. G. Tollis, Graph Drawing, Chapter 2",
        ],
        workedExample:
            "For K5 every set of four vertices contributes exactly one crossing pair, and there are five such sets, so every circular order has five crossings and the minimum is 5. For a triangle there is only one order and no pair of edges is disjoint, so the minimum is 0.",
    },
    id: "convex-crossing-number-exact",
    name: "Convex Crossing Number",
    category: "graph",
    complexity: { time: "O((n-1)! * m^2)", space: "O(n + m)" },
    defaultInput: { ids: DEFAULT_IDS, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the vertices and unique undirected edges",
        "fix one vertex to remove rotations of the circle",
        "grow a circular order one vertex at a time",
        "count crossings among edges whose endpoints are all placed",
        "compare that bound with the best order and prune if it cannot win",
        "at a complete order, update the best crossing count",
        "done: report the best order and its crossings",
    ],
};

export default module;
