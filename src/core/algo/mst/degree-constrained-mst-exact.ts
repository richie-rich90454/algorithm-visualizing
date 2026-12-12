/**
 * degree-constrained-mst-exact.ts – Degree-Constrained MST (Exact)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the minimum spanning tree subject to a per-vertex degree bound. The
 * problem is NP-hard (with bound 2 it asks for a Hamiltonian path), so this
 * module uses branch and bound: consider edges from lightest to heaviest and
 * branch on include/exclude. A branch is pruned when its weight already meets
 * the best complete tree, when a degree bound would be exceeded, when the edge
 * would close a cycle, or when too few edges remain to span the graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E) worst case, much less with pruning
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under consideration is YELLOW (comparing).
 *   - Included edges are GREEN (sorted); skipped edges flash RED (swapped).
 *   - The best complete tree so far is highlighted when it improves.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact, unlike the greedy degree-constrained heuristic.
 *   - The bound is admissible: a partial tree's weight never decreases.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The exact degree-constrained MST generator.
 *
 * @param input `{ vertices, edges, maxDegree }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            maxDegree?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["B", "D", 5],
        ["C", "D", 8],
        ["C", "E", 10],
        ["D", "E", 2],
        ["D", "F", 6],
        ["E", "F", 3],
    ];
    const maxDegree = Math.max(1, task.maxDegree ?? 2);

    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const sorted = [...edgeList]
        .map(([u, v, w], id) => ({ u, v, w, id }))
        .sort((a, b) => a.w - b.w || a.id - b.id);

    // Rollback-friendly union-find: no path compression, so undo is exact.
    const parent = new Map<string, string>(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while ((parent.get(root) ?? root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };

    const degree = new Array<number>(n).fill(0);
    const selected: number[] = [];
    let weight = 0;
    let bestWeight = Infinity;
    let bestEdges: number[] = [];

    let step = 0;

    const nodes = (): VisualEntity[] =>
        vertices.map((label, i) => ({
            id: `node-${label}`,
            type: "node" as const,
            label: `${label} d${degree[i]}`,
            value: label,
            state: degree[i] >= maxDegree ? "highlight" : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label, degree: degree[i] ?? 0 },
        }));

    const edges = (
        overrides: Map<number, EntityState> = new Map(),
        tree: number[] = selected,
    ): VisualEdge[] =>
        sorted.map((e, position) => ({
            id: `edge-${e.id}`,
            sourceId: `node-${e.u}`,
            targetId: `node-${e.v}`,
            label: String(e.w),
            state:
                overrides.get(position) ??
                (tree.includes(position) ? "sorted" : "idle"),
            directed: false,
        }));

    const frame = (
        description: string,
        codeLineNumber: number,
        overrides: Map<number, EntityState> = new Map(),
        tree: number[] = selected,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes(),
        edges: edges(overrides, tree),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            weight,
            best: bestWeight === Infinity ? -1 : bestWeight,
            selected: selected.length,
        },
    });

    yield frame(
        `Exact degree-constrained MST with bound ${maxDegree} – edges sorted lightest first.`,
        0,
    );
    step += 1;

    const dfs = function* (pos: number): Generator<VisualFrame, void, unknown> {
        if (weight >= bestWeight) {
            yield frame(`Weight ${weight} cannot beat the best ${bestWeight} – pruning.`, 2);
            step += 1;
            return;
        }
        if (selected.length === n - 1) {
            bestWeight = weight;
            bestEdges = [...selected];
            yield frame(`Complete spanning tree of weight ${weight} – new best under the degree bound.`, 6);
            step += 1;
            return;
        }
        if (pos >= sorted.length || selected.length + (sorted.length - pos) < n - 1) {
            yield frame("Not enough edges remain to span every vertex – pruning.", 2);
            step += 1;
            return;
        }

        const e = sorted[pos] as (typeof sorted)[number];
        const iu = index.get(e.u) ?? 0;
        const iv = index.get(e.v) ?? 0;

        yield frame(`Considering edge ${e.u}–${e.v} (weight ${e.w}).`, 1, new Map([[pos, "comparing"]]));
        step += 1;

        const ru = find(e.u);
        const rv = find(e.v);
        const canInclude = degree[iu]! < maxDegree && degree[iv]! < maxDegree && ru !== rv;

        if (canInclude) {
            parent.set(ru, rv);
            degree[iu] = (degree[iu] ?? 0) + 1;
            degree[iv] = (degree[iv] ?? 0) + 1;
            selected.push(pos);
            weight += e.w;

            yield frame(`Including ${e.u}–${e.v} – degrees stay within ${maxDegree}, no cycle.`, 4);
            step += 1;
            yield* dfs(pos + 1);

            selected.pop();
            weight -= e.w;
            degree[iu] = (degree[iu] ?? 0) - 1;
            degree[iv] = (degree[iv] ?? 0) - 1;
            parent.set(ru, ru);
        } else {
            yield frame(
                `Skipping ${e.u}–${e.v} – it would close a cycle or exceed the degree bound.`,
                3,
                new Map([[pos, "swapped"]]),
            );
            step += 1;
        }

        yield frame(`Excluding ${e.u}–${e.v} and continuing.`, 5, new Map([[pos, "swapped"]]));
        step += 1;
        yield* dfs(pos + 1);
    };

    yield* dfs(0);

    yield frame(
        `Optimal degree-bounded spanning tree has weight ${bestWeight}: ${bestEdges
            .map((p) => {
                const e = sorted[p] as (typeof sorted)[number];
                return `${e.u}–${e.v}(${e.w})`;
            })
            .join(", ")}.`,
        7,
        new Map(),
        bestEdges,
    );
}

/** The exact degree-constrained MST module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A degree bound turns the easy greedy MST into a hard combinatorial choice, so we search. Edges are tried lightest first; each branch either takes an edge or leaves it out. A branch dies as soon as its weight cannot beat the incumbent, a degree would overflow, a cycle would form, or too few edges remain.",
        invariants: [
            "Included edges always form a forest whose degrees respect the bound.",
            "bestWeight is the weight of some feasible spanning tree, so it is an upper bound.",
            "A pruned branch cannot contain a tree lighter than bestWeight because weights are nonnegative.",
        ],
        correctness:
            "The search enumerates every subset of edges exactly once through the include/exclude branching. A subset is rejected only when it is infeasible (cycle or degree overflow), cannot span the graph, or already weighs at least the best feasible tree found. Since edge weights are nonnegative, adding more edges never lowers the weight, so the bound is admissible. When the search ends, bestWeight is the minimum over all feasible spanning trees.",
        complexityRationale:
            "Without pruning the recursion visits 2^E subsets, and each node does O(V) work for union-find and frame bookkeeping, giving O(2^E · V) worst case. Pruning is usually dramatic on small dense graphs, but the exponential worst case is inherent because the problem is NP-hard.",
        uses: [
            "Designing networks with limited ports per node",
            "Clustering with bounded cluster degree",
            "Teaching branch and bound on a familiar combinatorial problem",
        ],
        references: [
            "Garey and Johnson, Computers and Intractability (1979), problem ND1",
            "Gabow and Tarjan, Efficient Algorithms for a Family of Matroid Intersection Problems (1984)",
        ],
        workedExample:
            "With the 6-vertex graph and bound 3, the ordinary MST (weight 13) already satisfies the bound. With bound 2 every spanning tree must be a Hamiltonian path; branch and bound rejects the cheap star-like edges once degrees reach 2 and settles on a path such as F–E–D–B–C–A of weight 13. With bound 1 no spanning tree exists at all.",
    },
    id: "degree-constrained-mst-exact",
    name: "Degree-Constrained MST (Exact)",
    category: "mst",
    complexity: { time: "O(2^E · V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["B", "D", 5],
            ["C", "D", 8],
            ["C", "E", 10],
            ["D", "E", 2],
            ["D", "F", 6],
            ["E", "F", 3],
        ],
        maxDegree: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort edges by weight and start with an empty tree",
        "take the next edge in sorted order",
        "if the current weight cannot beat the best, or too few edges remain, prune",
        "if the edge closes a cycle or exceeds a degree bound, skip it",
        "otherwise include it and recurse",
        "exclude it and recurse",
        "when the tree spans every vertex, record it if it is the best so far",
        "done: report the best tree under the degree bound",
    ],
};

export default module;
