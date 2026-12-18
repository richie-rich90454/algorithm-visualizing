/**
 * potential-search.ts – Potential Search (Anytime Heuristic Search)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Potential Search looks for a path whose cost is at most a given bound C.
 * Instead of ordering the open list by f = g + h, it orders by the potential
 *
 *     p(n) = (C − g(n)) / h(n)
 *
 * with p = ∞ at the target. A large potential means a node has plenty of slack
 * relative to its estimated remaining work, so it is expanded first. Nodes
 * with g + h > C are discarded because an admissible h proves they cannot
 * finish within the bound. The result is anytime: a loose bound yields a quick
 * feasible answer, and C equal to the optimum yields an optimal one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V² + E) with a linear scan of the open list, O((V + E) log V) with a heap
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The expanded node is YELLOW (comparing); settled nodes are GREEN.
 *   - Nodes pruned by the bound are RED (error); the final path is CYAN.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

const DEFAULT_GRAPH: Record<string, Array<[string, number]>> = {
    A: [
        ["B", 2],
        ["C", 5],
    ],
    B: [
        ["C", 1],
        ["D", 6],
    ],
    C: [
        ["D", 2],
        ["E", 4],
    ],
    D: [
        ["E", 1],
        ["F", 3],
    ],
    E: [["F", 2]],
    F: [],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            start?: string;
            target?: string;
            bound?: number;
        } | null) ?? {};
    const graph = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((neighbors) => neighbors.map(([v]) => v)),
        ]),
    ].sort();
    const start = task.start && labels.includes(task.start) ? task.start : (labels[0] ?? "A");
    const target = task.target && labels.includes(task.target) ? task.target : "F";
    const bound = Number.isFinite(task.bound) ? (task.bound as number) : 9;

    const nodes = makeGraphNodes(labels);
    const edges = makeWeightedEdges(graph);

    // Hop distance is admissible because every edge costs at least 1.
    const hops = new Map<string, number>();
    for (const label of labels) {
        hops.set(label, Infinity);
    }
    hops.set(target, 0);
    const reverse = new Map<string, string[]>();
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const [v] of neighbors) {
            const list = reverse.get(v) ?? [];
            list.push(u);
            reverse.set(v, list);
        }
    }
    // Hop distance times the smallest edge weight is admissible for any
    // nonnegative weights (a path with k edges costs at least k·minWeight).
    const queue = [target];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        for (const v of reverse.get(u) ?? []) {
            if ((hops.get(v) ?? Infinity) > (hops.get(u) ?? 0) + 1) {
                hops.set(v, (hops.get(u) ?? 0) + 1);
                queue.push(v);
            }
        }
    }

    let minWeight = Infinity;
    for (const neighbors of Object.values(graph)) {
        for (const [, weight] of neighbors) {
            minWeight = Math.min(minWeight, weight);
        }
    }
    if (minWeight > 0 && minWeight < 1) {
        for (const [label, d] of hops) {
            if (Number.isFinite(d)) hops.set(label, d * minWeight);
        }
    }

    const g = new Map<string, number>(labels.map((label) => [label, Infinity]));
    const parent = new Map<string, string | null>(labels.map((label) => [label, null]));
    const settled = new Set<string>();
    const pruned = new Set<string>();
    const open: string[] = [start];
    g.set(start, 0);

    const potential = (v: string): number => {
        const cost = g.get(v) ?? Infinity;
        const h = hops.get(v) ?? Infinity;
        if (h === 0) {
            return Infinity;
        }
        if (!Number.isFinite(h)) {
            return -Infinity;
        }
        return (bound - cost) / h;
    };

    const states = new Map<string, EntityState>();
    let current: string | null = null;
    let found = -1;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: 0,
            entities: nodes.map((node) => {
                const label = node.id.replace("node-", "");
                return {
                    ...node,
                    state:
                        states.get(label) ??
                        (settled.has(label)
                            ? "sorted"
                            : pruned.has(label)
                              ? "error"
                              : open.includes(label)
                                ? "visited"
                                : "idle"),
                    metadata: {
                        ...node.metadata,
                        g: Number.isFinite(g.get(label)) ? (g.get(label) as number) : -1,
                        h: Number.isFinite(hops.get(label)) ? (hops.get(label) as number) : -1,
                    },
                };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
        return frame;
    };

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame = snap(description, codeLineNumber, meta);
        frame.stepNumber = step;
        step += 1;
        return frame;
    };

    if (labels.length === 0) {
        yield emit("Empty graph – nothing to search.", 0, { cost: -1, found: false });
        return;
    }

    yield emit(
        `Potential search from ${start} to ${target} with bound C = ${bound}; h is the BFS hop distance.`,
        0,
        { bound, cost: -1, found: false },
    );

    while (open.length > 0) {
        let bestIndex = 0;
        for (let i = 1; i < open.length; i += 1) {
            const candidate = open[i] as string;
            const best = open[bestIndex] as string;
            const pc = potential(candidate);
            const pb = potential(best);
            if (
                pc > pb ||
                (pc === pb && (g.get(candidate) ?? Infinity) < (g.get(best) ?? Infinity))
            ) {
                bestIndex = i;
            }
        }
        const u = open.splice(bestIndex, 1)[0] as string;
        current = u;
        states.set(u, "comparing");
        yield emit(
            `Expand ${u}: g=${g.get(u)} h=${hops.get(u)} potential=${Number.isFinite(potential(u)) ? potential(u).toFixed(2) : "∞"}.`,
            1,
            { bound, expanded: u, cost: -1, found: false },
        );

        if (u === target) {
            found = g.get(u) ?? -1;
            states.set(u, "sorted");
            yield emit(`Target ${target} reached with cost ${found} ≤ C.`, 2, {
                bound,
                cost: found,
                found: true,
            });
            break;
        }

        settled.add(u);
        states.set(u, "sorted");
        for (const [v, weight] of graph[u] ?? []) {
            const candidate = (g.get(u) ?? Infinity) + weight;
            yield emit(`Edge ${u} → ${v} (w=${weight}): candidate ${candidate}.`, 3, {
                bound,
                edge: `${u}-${v}`,
                cost: -1,
                found: false,
            });
            if (candidate < (g.get(v) ?? Infinity)) {
                g.set(v, candidate);
                parent.set(v, u);
                if (!open.includes(v)) {
                    open.push(v);
                }
                states.set(v, "visited");
                yield emit(`Improve ${v} to g=${candidate} through ${u}.`, 4, {
                    bound,
                    cost: -1,
                    found: false,
                });
            }
            if ((g.get(v) ?? Infinity) + (hops.get(v) ?? Infinity) > bound) {
                const index = open.indexOf(v);
                if (index >= 0) {
                    open.splice(index, 1);
                }
                pruned.add(v);
                states.set(v, "error");
                yield emit(
                    `Discard ${v}: g + h = ${(g.get(v) ?? 0) + (hops.get(v) ?? 0)} > C = ${bound}.`,
                    5,
                    { bound, cost: -1, found: false },
                );
            }
        }
    }

    if (found >= 0) {
        let cursor: string | null = target;
        while (cursor) {
            states.set(cursor, "path");
            cursor = parent.get(cursor) ?? null;
        }
    }

    yield emit(
        found >= 0
            ? `Done – first solution within the bound costs ${found}.`
            : `Done – no solution within C = ${bound}.`,
        6,
        { bound, cost: found, found: found >= 0 },
    );
}

const module: AlgorithmModule = {
    id: "potential-search",
    name: "Potential Search",
    category: "shortest-path",
    complexity: { time: "O(V² + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH, start: "A", target: "F", bound: 8 },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize: g[s] ← 0, open ← {s}, bound C",
        "while open is not empty: pop the node n with maximum potential (C − g)/h",
        "if n is the target: stop with cost g[n]",
        "for each edge n → v of weight w: candidate ← g[n] + w",
        "if candidate < g[v]: set g[v] ← candidate and insert v",
        "discard any node with g + h > C: it cannot finish within the bound",
        "done: return the best solution found, or none within C",
    ],
    education: {
        intuition:
            "When you only need a path below a budget C, the exact remaining cost matters less than how much slack is left. Potential divides the slack C − g by the estimated remaining cost h: a node with plenty of slack per unit of expected work is the most promising. The bound also lets the search throw away anything that provably cannot finish on time.",
        invariants: [
            "Every open node satisfies g + h ≤ C when it was inserted.",
            "g[v] is the best known cost from the start to v.",
            "h is admissible: it never overestimates the true remaining distance.",
        ],
        correctness:
            "Pruning is safe because an admissible h gives g(n) + h(n) > C for every completion through n, so no path through n can cost at most C. Every non-pruned node is eventually expanded, so if a path of cost at most C exists the target is reached. When C equals the optimal cost, every solution found has cost between the optimum and C, hence exactly the optimum. For a loose C the first solution is only guaranteed to be within C, which is the anytime trade-off.",
        complexityRationale:
            "Each expansion scans the open list, giving O(V²) over at most V expansions, plus O(E) edge relaxations. A heap keyed by potential lowers the scan to O(log V) per operation. Distances, parents, and the graph itself take O(V + E) space.",
        uses: [
            "Anytime planning when a cost target is known",
            "Bounded-cost routing and resource budgets",
            "A bridge between A* and the focal-search family",
        ],
        references: [
            "Stern, Puzis, and Felner, Potential Search: A Bounded-Cost Search Algorithm, ICAPS 2011",
            "Pearl, Heuristics: Intelligent Search Strategies for Computer Problem Solving, 1984",
        ],
        workedExample:
            "With C = 8, the search reaches F at cost 8. Along the way, a tentative route to some vertex has g + h greater than 8 and is discarded, since it cannot finish within the bound; a cheaper route to the same vertex may still re-enter the open list later.",
    },
};

export default module;
