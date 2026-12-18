/**
 * bandwidth-exact.ts – Exact Graph Bandwidth (Branch and Bound)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The bandwidth of a graph is the smallest number b such that the vertices can
 * be lined up in some order with every edge spanning at most b positions. It
 * models problems where nearby objects must be physically close: laying out a
 * circuit, storing a sparse matrix, or assigning processors so that
 * communicating tasks sit near each other.
 *
 * Finding the exact bandwidth is NP-hard, so this module searches the space of
 * orderings directly. Vertices are placed left to right; after each placement
 * the widest edge seen so far is the partial bandwidth. A branch is abandoned
 * as soon as that value cannot improve on the best complete ordering found so
 * far, which turns a factorial search into a much smaller one on typical
 * inputs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! · n) worst case
 *   Space: O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being placed is YELLOW (comparing).
 *   - Vertices already fixed in the prefix are BLUE (visited).
 *   - Edges that exceed the current best are RED (error).
 *   - The final ordering is GREEN (sorted) with every edge on a path state.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The partial bandwidth never decreases as more vertices are placed.
 *   - Pruning only removes branches that cannot beat the current best, so the
 *     answer stays exact.
 *   - Any ordering is an upper bound, and best starts at n, which is always
 *     attainable because an edge spans at most n − 1 positions.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type BandwidthExtra = Record<string, number | string | boolean | string[]>;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D", "E"],
        D: ["B", "C", "E", "F"],
        E: ["C", "D", "F"],
        F: ["D", "E"],
    };

    const labels = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adj: number[][] = Array.from({ length: n }, () => []);
    const pairs: Array<[number, number]> = [];
    const seen = new Set<string>();
    for (const [u, neighbors] of Object.entries(adjacency)) {
        const iu = index.get(u);
        if (iu === undefined) {
            continue;
        }
        for (const v of neighbors) {
            const iv = index.get(v);
            if (iv === undefined || iu === iv) {
                continue;
            }
            const key = iu < iv ? `${iu}-${iv}` : `${iv}-${iu}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            adj[iu]?.push(iv);
            adj[iv]?.push(iu);
            pairs.push([Math.min(iu, iv), Math.max(iu, iv)]);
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

    const pos: number[] = Array(n).fill(-1);
    const order: number[] = [];
    let best = n;
    let bestOrder: number[] = [];
    let curMax = 0;
    let current = -1;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: BandwidthExtra = {},
        mode: "search" | "final" = "search",
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node, i) => ({
            ...node,
            label:
                pos[i] >= 0 && pos[i] !== undefined ? `${labels[i]}@${pos[i]}` : (labels[i] ?? ""),
            state:
                mode === "final"
                    ? "sorted"
                    : i === current
                      ? "comparing"
                      : (pos[i] ?? -1) >= 0
                        ? "visited"
                        : "unvisited",
        }));
        const frameEdges: VisualEdge[] = edges.map((edge, k) => {
            const pair = pairs[k];
            if (!pair) {
                return { ...edge };
            }
            const [u, v] = pair;
            const stretch =
                (pos[u] ?? -1) >= 0 && (pos[v] ?? -1) >= 0
                    ? Math.abs((pos[u] as number) - (pos[v] as number))
                    : -1;
            let state: VisualEdge["state"] = "idle";
            if (stretch >= 0) {
                if (mode === "final") {
                    state = "path";
                } else if (stretch >= best) {
                    state = "error";
                } else {
                    state = "path";
                }
            }
            return { ...edge, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges: frameEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                placed: order.length,
                best,
                currentMax: curMax,
                ...extra,
            },
        };
    };

    if (n === 0) {
        yield snap("Empty graph – bandwidth is 0.", 0);
        return;
    }

    // shortcut: the exact search explores n! orderings.
    if (n > 8) {
        yield snap(`Input has ${n} vertices; the exact search is capped at 8.`, 0, {
            bandwidth: "undecided",
            capped: true,
        });
        return;
    }

    yield snap("Exact bandwidth – search orderings, pruning hopeless prefixes.", 0);
    yield snap(`Initial upper bound best = ${best}: no edge can span more than n − 1.`, 1);

    function* dfs(p: number): Generator<VisualFrame, void, unknown> {
        for (let v = 0; v < n; v += 1) {
            if ((pos[v] ?? -1) !== -1) {
                continue;
            }
            current = v;
            yield snap(`Try placing ${labels[v]} at position ${p}.`, 2);

            pos[v] = p;
            order[p] = v;
            let added = 0;
            for (const u of adj[v] ?? []) {
                if ((pos[u] ?? -1) !== -1) {
                    added = Math.max(added, p - (pos[u] as number));
                }
            }
            const saved = curMax;
            curMax = Math.max(curMax, added);
            yield snap(`Placed ${labels[v]} at ${p}; partial bandwidth ${curMax}.`, 3);

            if (curMax >= best) {
                yield snap(`Prune: partial bandwidth ${curMax} cannot beat best ${best}.`, 4);
            } else if (p === n - 1) {
                best = curMax;
                bestOrder = [...order];
                yield snap(`Complete ordering with bandwidth ${curMax} – new best.`, 5);
            } else {
                yield snap(`Descend to position ${p + 1}.`, 4);
                yield* dfs(p + 1);
            }

            pos[v] = -1;
            order.pop();
            curMax = saved;
            current = -1;
            yield snap(`Backtrack from ${labels[v]}.`, 4);
        }
    }

    yield* dfs(0);

    for (let p = 0; p < bestOrder.length; p += 1) {
        const v = bestOrder[p];
        if (v !== undefined) {
            pos[v] = p;
        }
    }
    yield snap(
        `Done – minimum bandwidth ${best} for order [${bestOrder.map((v) => labels[v]).join(", ")}].`,
        6,
        { bandwidth: best, order: bestOrder.map((v) => labels[v] ?? "") },
        "final",
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Line the vertices up in some order and look at the widest edge: its endpoints are far apart. The bandwidth is the smallest such widest edge over all orderings. Because checking every ordering is hopeless, the search places vertices one at a time and gives up on a prefix as soon as its widest edge already ties or beats the best full ordering seen so far.",
        invariants: [
            "The partial bandwidth of a prefix is the maximum stretch among edges whose both endpoints are placed.",
            "The partial bandwidth never decreases when another vertex is placed.",
            "The best complete ordering found so far is always a valid upper bound on the answer.",
        ],
        correctness:
            "The search enumerates every complete ordering exactly once: at each position it tries every unplaced vertex, and it only skips a prefix when that prefix's partial bandwidth is at least the best complete bandwidth already known. Since extending a prefix can only keep or raise the maximum stretch, no skipped prefix can lead to a strictly better ordering. When the search ends, best is therefore the minimum over all orderings.",
        complexityRationale:
            "In the worst case every permutation is explored, giving n! leaves and O(n) work per placement. Pruning usually removes most branches. The position array, the ordering, and the adjacency lists together use O(n + m) space.",
        uses: [
            "Sparse matrix envelope and profile minimization",
            "VLSI placement and circuit layout",
            "Processor assignment for communicating tasks",
            "Frequency assignment and register allocation",
        ],
        references: [
            "M. R. Garey and D. S. Johnson, Computers and Intractability, 1979 (bandwidth is NP-hard)",
            "E. Cuthill and J. McKee, Reducing the bandwidth of sparse symmetric matrices, 1969",
            "C. H. Papadimitriou, The NP-completeness of the bandwidth minimization problem, 1976",
        ],
        workedExample:
            "On a 6-cycle the ordering A, B, C, D, E, F leaves the closing edge F–A spanning 5 positions. Reordering as A, B, F, C, E, D puts every edge within 2 positions, and no ordering does better, so the bandwidth is 2.",
    },
    id: "bandwidth-exact",
    name: "Exact Graph Bandwidth",
    category: "graph",
    complexity: { time: "O(n! · n)", space: "O(n + m)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D", "E"],
            D: ["B", "C", "E", "F"],
            E: ["C", "D", "F"],
            F: ["D", "E"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and label its n vertices",
        "best ← n (no edge can span more than n − 1 positions)",
        "pick an unplaced vertex v for the next position p",
        "place v at p and update the partial bandwidth",
        "if the partial bandwidth is already ≥ best, prune this branch; otherwise descend to p + 1 or undo and try the next candidate",
        "if p is the last position, record the ordering as the new best",
        "done: report the ordering with the smallest maximum edge stretch",
    ],
};

export default module;
