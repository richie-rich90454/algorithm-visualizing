/**
 * maximum-cut-exact.ts – Exact Maximum Cut by Branch and Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cut of a graph is a split of its vertices into two sides, and its size is
 * the number of edges with endpoints on different sides. Finding the largest
 * cut is NP-hard, so this module searches the assignment space directly.
 *
 * Vertices are assigned one at a time. After each assignment the search knows
 * the exact cut among assigned vertices and an optimistic bound for the rest:
 * every unassigned vertex may take whichever side gives it more edges to
 * assigned neighbors, and every edge between two unassigned vertices may still
 * contribute one. If that bound cannot beat the best complete cut found so
 * far, the whole branch is abandoned. The result is exact, and on small dense
 * graphs the bound prunes most of the 2^n assignments.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · (n + m)) worst case
 *   Space: O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices assigned to side 0 are BLUE (visited); side 1 is ORANGE (active).
 *   - The vertex being assigned is YELLOW (comparing).
 *   - Cut edges are drawn in the PATH state; the final cut is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The optimistic bound is never below the best completion of the branch.
 *   - Pruning therefore never removes an optimal assignment.
 *   - For K_n the maximum cut is floor(n²/4); for an odd cycle it is n − 1.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

/** Input shape: an undirected adjacency list. */
interface MaxCutInput {
    graph?: Record<string, string[]>;
}

type CutExtra = Record<string, number | string | boolean | number[] | string[]>;

const MAX_VERTICES = 20;

/**
 * The maximum cut generator.
 *
 * @param input `{ graph }` – an adjacency list; parallel edges are collapsed.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MaxCutInput | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "E"],
        B: ["A", "C", "E"],
        C: ["A", "B", "D"],
        D: ["C", "E", "F"],
        E: ["A", "B", "D", "F"],
        F: ["D", "E"],
    };
    const labels = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adj: number[] = Array.from({ length: n }, () => 0);
    const pairs: Array<[number, number]> = [];
    const seen = new Set<string>();
    for (const [u, raw] of Object.entries(adjacency)) {
        const iu = index.get(u);
        if (iu === undefined) {
            continue;
        }
        for (const v of raw) {
            const iv = index.get(v);
            if (iv === undefined || iv === iu) {
                continue;
            }
            adj[iu] = (adj[iu] ?? 0) | (1 << iv);
            adj[iv] = (adj[iv] ?? 0) | (1 << iu);
            const key = iu < iv ? `${iu}-${iv}` : `${iv}-${iu}`;
            if (!seen.has(key)) {
                seen.add(key);
                pairs.push([Math.min(iu, iv), Math.max(iu, iv)]);
            }
        }
    }
    const nodes = makeGraphNodes(labels);
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${labels[u]}-${labels[v]}`,
        sourceId: `node-${labels[u]}`,
        targetId: `node-${labels[v]}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const side: number[] = Array(n).fill(-1);
    let current = -1;
    let best = 0;
    let bestAssignment: number[] = Array(n).fill(0);
    let step = 0;

    const snap = (description: string, line: number, extra: CutExtra = {}): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node, i) => ({
            ...node,
            state:
                i === current
                    ? "comparing"
                    : side[i] === 0
                      ? "visited"
                      : side[i] === 1
                        ? "active"
                        : "unvisited",
        }));
        const frameEdges = edges.map((edge, k) => {
            const pair = pairs[k];
            if (!pair) {
                return { ...edge };
            }
            const [u, v] = pair;
            const cut = side[u] >= 0 && side[v] >= 0 && side[u] !== side[v];
            return { ...edge, state: cut ? ("path" as const) : ("idle" as const) };
        });
        return {
            stepNumber: step++,
            entities,
            edges: frameEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                assigned: side.filter((value) => value >= 0).length,
                best,
                ...extra,
            },
        };
    };

    yield snap(`Exact maximum cut on ${n} vertices and ${pairs.length} edges.`, 0);
    if (n === 0) {
        yield snap("Empty graph – the maximum cut is 0.", 6, { maxCut: 0 });
        return;
    }
    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact search is capped at ${MAX_VERTICES}, so the maximum cut is undecided.`,
            6,
            { maxCut: "undecided", capped: true },
        );
        return;
    }

    // ---- Line 1: branch on high-degree vertices first. ----
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
        const difference = popcount(adj[b] ?? 0) - popcount(adj[a] ?? 0);
        return difference !== 0 ? difference : a - b;
    });
    function popcount(x: number): number {
        let count = 0;
        let value = x;
        while (value !== 0) {
            value &= value - 1;
            count += 1;
        }
        return count;
    }
    yield snap(`Branching order: ${order.map((v) => labels[v]).join(", ")}.`, 0, {
        order: order.map((v) => labels[v] ?? ""),
    });

    const optimisticBound = (cut: number): number => {
        let bound = cut;
        for (let v = 0; v < n; v += 1) {
            if (side[v] >= 0) {
                continue;
            }
            let zero = 0;
            let one = 0;
            for (let w = 0; w < n; w += 1) {
                if (((adj[v] ?? 0) >> w) & 1 && side[w] >= 0) {
                    if (side[w] === 0) {
                        zero += 1;
                    } else {
                        one += 1;
                    }
                }
            }
            bound += Math.max(zero, one);
        }
        for (const [u, v] of pairs) {
            if (side[u] < 0 && side[v] < 0) {
                bound += 1;
            }
        }
        return bound;
    };

    function* dfs(position: number, cut: number): Generator<VisualFrame, void, unknown> {
        if (position === n) {
            yield snap(`Complete assignment with cut ${cut}.`, 5, { cut });
            if (cut > best) {
                best = cut;
                bestAssignment = [...side];
                yield snap(`New best cut ${best}.`, 5, { cut, bestCut: best });
            }
            return;
        }

        // ---- Line 2: the next vertex to branch on. ----
        const v = order[position] as number;
        current = v;
        yield snap(`Choose next vertex ${labels[v]} (position ${position}).`, 1, {
            vertex: labels[v] ?? "",
        });

        for (const choice of [0, 1]) {
            side[v] = choice;
            let added = 0;
            for (let w = 0; w < n; w += 1) {
                if (((adj[v] ?? 0) >> w) & 1 && side[w] >= 0 && side[w] !== choice) {
                    added += 1;
                }
            }
            const nextCut = cut + added;

            // ---- Lines 3-4: try both sides. ----
            yield snap(
                `Assign ${labels[v]} to side ${choice} (+${added} cut edges).`,
                choice === 0 ? 2 : 3,
                { cut: nextCut, added },
            );

            // ---- Line 5: the exact cut so far. ----
            yield snap(`Cut among assigned vertices is ${nextCut}.`, 2, { cut: nextCut });

            // ---- Line 6: the optimistic completion. ----
            const bound = optimisticBound(nextCut);
            yield snap(`Optimistic bound for this branch: ${bound} (best ${best}).`, 4, {
                bound,
                cut: nextCut,
            });

            // ---- Line 7: prune or descend. ----
            if (bound > best) {
                yield snap(`Bound ${bound} beats best ${best} – descend.`, 4, {
                    bound,
                    cut: nextCut,
                });
                yield* dfs(position + 1, nextCut);
            } else {
                yield snap(`Prune: bound ${bound} ≤ best ${best}.`, 4, { bound, cut: nextCut });
            }

            // ---- Line 9: undo and try the other side. ----
            side[v] = -1;
            yield snap(`Backtrack from ${labels[v]}.`, 4, { cut });
        }
        current = -1;
    }

    yield* dfs(0, 0);

    // ---- Line 10: the answer. ----
    current = -1;
    for (let v = 0; v < n; v += 1) {
        side[v] = bestAssignment[v] ?? 0;
    }
    yield snap(
        `Done – maximum cut ${best} with sides {${labels
            .filter((_, v) => side[v] === 0)
            .join(",")}} | {${labels.filter((_, v) => side[v] === 1).join(",")}}.`,
        6,
        { maxCut: best, bestCut: best },
    );
}

/** The exact maximum cut module, registered with the engine. */
const module: AlgorithmModule = {
    id: "maximum-cut-exact",
    name: "Exact Maximum Cut",
    category: "graph",
    complexity: { time: "O(2^n · (n + m))", space: "O(n + m)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "E"],
            B: ["A", "C", "E"],
            C: ["A", "B", "D"],
            D: ["C", "E", "F"],
            E: ["A", "B", "D", "F"],
            F: ["D", "E"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read graph G = (V, E) and order the vertices for branching",
        "choose the next unassigned vertex v",
        "try assigning v to side 0, updating the cut with edges to assigned neighbors",
        "try assigning v to side 1, updating the cut with edges to assigned neighbors",
        "bound ← cut + optimistic contribution; prune this branch if bound ≤ best; undo the assignment and continue",
        "if every vertex is assigned, record the best cut",
        "done: report the maximum cut",
    ],
    education: {
        intuition:
            "Every vertex ends up on one of two sides, so there are 2^n possible cuts. The search assigns vertices one by one and tracks the cut among assigned vertices exactly. For the rest it is deliberately optimistic: each unassigned vertex is allowed its better side against the assigned ones, and every unassigned edge is allowed to be cut. If even that dream cannot beat the best cut already found, no completion of this branch is worth exploring.",
        invariants: [
            "The current cut counts exactly the edges whose two endpoints are assigned to opposite sides.",
            "The bound is at least the cut of every completion of the current partial assignment.",
            "best is always the size of some valid complete cut.",
            "An assignment is undone before the sibling branch is tried.",
        ],
        correctness:
            "The search enumerates every complete assignment: each vertex is tried on both sides, and the recursion only stops a branch when its optimistic bound is at most best. Since the bound dominates every completion, a pruned branch cannot contain a cut larger than best. When a complete assignment beats best it is recorded with its sides. At the end no assignment remains unexplored, so best is the maximum cut.",
        complexityRationale:
            "There are 2^n complete assignments, and each node of the search tree computes the cut contribution and the bound in O(n + m) by scanning neighbors and edges. Pruning usually removes most of the tree. The side array, best assignment, and adjacency lists use O(n + m) space.",
        uses: [
            "Ground truth for testing Max-Cut heuristics and SDP rounding",
            "Statistical physics: the ground state of an Ising spin glass without a field",
            "VLSI design and circuit layer assignment",
            "Benchmarking approximation ratios on small dense instances",
        ],
        references: [
            "R. M. Karp, Reducibility among combinatorial problems, 1972 (Max-Cut is NP-hard)",
            "M. X. Goemans and D. P. Williamson, Improved approximation algorithms for maximum cut, JACM, 1995",
            "S. Sahni and T. Gonzalez, P-complete approximation problems, JACM, 1976",
        ],
        workedExample:
            "On a 5-cycle, putting consecutive vertices on alternating sides cuts all five edges except the closing one, for a cut of 4. No assignment cuts all five because a 5-cycle is not bipartite, so 4 is optimal. On K_4, splitting into two pairs cuts 2·2 = 4 edges, and every assignment cuts at most floor(4²/4) = 4.",
    },
};

export default module;
