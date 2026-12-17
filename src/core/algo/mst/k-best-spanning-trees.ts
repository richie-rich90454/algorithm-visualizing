/**
 * k-best-spanning-trees.ts – K Best Spanning Trees (Lawler partitioning)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Enumerates the k lightest spanning trees of an undirected weighted graph,
 * not just the single minimum one. It uses Lawler's best-first partitioning:
 *
 *   1. Solve the unconstrained MST; output it.
 *   2. For the tree just output with edge sequence e0, e1, ... and a parent
 *      subproblem (included I, excluded X), create one child per position i:
 *         included = I ∪ {e0, ..., e_{i-1}},  excluded = X ∪ {e_i}.
 *      The children partition every remaining spanning tree except the one
 *      already output.
 *   3. Put each feasible child in a priority queue keyed by its MST weight.
 *   4. Pop the lightest, output it, and branch again.
 *
 * Each child is solved with a constrained Kruskal: union the forced edges
 * first, then scan the allowed edges in weight order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · E · (E log E)) worst case – up to E constrained MSTs per pop
 *   Space: O(k · E) for the queued subproblems
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Forced (included) edges are BLUE (active).
 *   - The constrained MST of a popped subproblem is GREEN (sorted).
 *   - Excluded edges are RED (swapped).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type WEdge = [string, string, number];

interface SubProblem {
    included: number[];
    excluded: number[];
    solution: number[];
    weight: number;
    serial: number;
}

/** Union-find over vertex labels. */
class UnionFind {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (!this.parent.has(x)) {
            this.parent.set(x, x);
        }
        const root = this.parent.get(x) as string;
        if (root !== x) {
            this.parent.set(x, this.find(root));
        }
        return this.parent.get(x) as string;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) {
            return false;
        }
        this.parent.set(ra, rb);
        return true;
    }
}

/** Solve the MST under the constraints, or null if no spanning tree exists. */
function constrainedMST(
    vertices: string[],
    edges: WEdge[],
    order: number[],
    included: number[],
    excluded: number[],
): { solution: number[]; weight: number } | null {
    const uf = new UnionFind();
    const solution: number[] = [];
    let weight = 0;

    for (const e of included) {
        const [u, v, w] = edges[e] as WEdge;
        if (!uf.union(u, v)) {
            return null;
        }
        solution.push(e);
        weight += w;
    }

    const excludedSet = new Set(excluded);
    const includedSet = new Set(included);
    for (const e of order) {
        if (excludedSet.has(e) || includedSet.has(e)) {
            continue;
        }
        const [u, v, w] = edges[e] as WEdge;
        if (uf.union(u, v)) {
            solution.push(e);
            weight += w;
            if (solution.length === vertices.length - 1) {
                break;
            }
        }
    }

    return solution.length === vertices.length - 1 ? { solution, weight } : null;
}

/** The K Best Spanning Trees generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: string[]; edges?: WEdge[]; k?: number } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: WEdge[] = task.edges ?? [
        ["A", "B", 1],
        ["A", "C", 2],
        ["B", "C", 1],
        ["B", "D", 3],
        ["C", "D", 1],
        ["C", "E", 4],
        ["D", "E", 2],
    ];
    const k = Math.max(1, Math.min(task.k ?? 4, 12));

    const nodes = makeGraphNodes(vertices);
    const order = edgeList
        .map((_, i) => i)
        .sort((a, b) => (edgeList[a]?.[2] ?? 0) - (edgeList[b]?.[2] ?? 0) || a - b);

    let step = 0;
    const ranked: Array<{ solution: number[]; weight: number }> = [];
    let serial = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        included: Set<number>,
        excluded: Set<number>,
        solution: Set<number>,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const state = (i: number): EntityState => {
            if (solution.has(i)) return "sorted";
            if (included.has(i)) return "active";
            if (excluded.has(i)) return "swapped";
            return "idle";
        };
        const edges: VisualEdge[] = edgeList.map(([u, v, w], i) => ({
            id: `edge-${i}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: String(w),
            state: state(i),
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    yield frame(
        `Enumerate the ${k} lightest spanning trees of ${vertices.length} vertices, ${edgeList.length} edges.`,
        0,
        new Set(),
        new Set(),
        new Set(),
        { k },
    );

    const first = constrainedMST(vertices, edgeList, order, [], []);
    if (!first) {
        yield frame(
            "The graph is disconnected – no spanning tree exists.",
            1,
            new Set(),
            new Set(),
            new Set(),
            {
                weights: [],
            },
        );
        return;
    }

    yield frame(
        `Unconstrained MST solved: weight ${first.weight} using edges ${first.solution.join(", ")}.`,
        1,
        new Set(),
        new Set(),
        new Set(first.solution),
        { weight: first.weight },
    );

    const heap: SubProblem[] = [
        {
            included: [],
            excluded: [],
            solution: first.solution,
            weight: first.weight,
            serial: serial++,
        },
    ];
    yield frame(
        `Priority queue seeded with the unconstrained MST (weight ${first.weight}).`,
        2,
        new Set(),
        new Set(),
        new Set(first.solution),
        { queued: heap.length, weight: first.weight },
    );

    while (heap.length > 0 && ranked.length < k) {
        // Pop the lightest subproblem; ties break on insertion order.
        heap.sort((a, b) => a.weight - b.weight || a.serial - b.serial);
        const best = heap.shift() as SubProblem;
        yield frame(
            `Pop the lightest subproblem: weight ${best.weight}, ${best.included.length} forced and ${best.excluded.length} excluded edge(s).`,
            3,
            new Set(best.included),
            new Set(best.excluded),
            new Set(best.solution),
            { queued: heap.length, weight: best.weight },
        );
        ranked.push({ solution: best.solution, weight: best.weight });
        yield frame(
            `#${ranked.length}: spanning tree of weight ${best.weight} (${best.solution.join(", ")}).`,
            4,
            new Set(best.included),
            new Set(best.excluded),
            new Set(best.solution),
            { rank: ranked.length, weight: best.weight, solution: best.solution },
        );

        // Partition the remaining trees: exclude the i-th solution edge while
        // forcing every earlier solution edge.
        const prefix: number[] = [...best.included];
        for (const edge of best.solution) {
            if (best.included.includes(edge)) {
                continue;
            }
            const child = constrainedMST(vertices, edgeList, order, prefix, [
                ...best.excluded,
                edge,
            ]);
            if (child) {
                heap.push({
                    included: [...prefix],
                    excluded: [...best.excluded, edge],
                    solution: child.solution,
                    weight: child.weight,
                    serial: serial++,
                });
                yield frame(
                    `Child forces [${prefix.join(", ")}] and excludes ${edge}: constrained Kruskal gives weight ${child.weight}.`,
                    5,
                    new Set(prefix),
                    new Set([...best.excluded, edge]),
                    new Set(child.solution),
                    { queued: heap.length, weight: child.weight },
                );
            }
            prefix.push(edge);
        }
    }

    yield frame(
        `K best spanning trees complete – weights ${ranked.map((r) => r.weight).join(", ")}.`,
        6,
        new Set(),
        new Set(),
        new Set(ranked[ranked.length - 1]?.solution ?? []),
        {
            weights: ranked.map((r) => r.weight),
            trees: ranked.map((r) => r.solution.join(",")),
            count: ranked.length,
        },
    );
}

/** The K Best Spanning Trees module, registered with the engine. */
const module: AlgorithmModule = {
    id: "k-best-spanning-trees",
    name: "K Best Spanning Trees",
    category: "mst",
    complexity: { time: "O(k E^2 log E)", space: "O(k E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["A", "C", 2],
            ["B", "C", 1],
            ["B", "D", 3],
            ["C", "D", 1],
            ["C", "E", 4],
            ["D", "E", 2],
        ],
        k: 4,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "solve the unconstrained minimum spanning tree",
        "push it into a priority queue keyed by total weight",
        "pop the lightest subproblem and output its tree",
        "for each edge e_i of that tree not already forced",
        "create a child forcing e_0..e_{i-1} and excluding e_i",
        "solve each child with constrained Kruskal and enqueue if feasible",
        "done: the popped trees are the k lightest, in order",
    ],
    education: {
        intuition:
            "The second-best tree must differ from the best one somewhere. Lawler's trick is to split all remaining trees by the first place they differ: force the best tree's first i edges and forbid its i-th edge. Each child subproblem is an ordinary MST with some edges forced and some forbidden, and the children together cover every tree except the one already output. A priority queue then always hands back the next lightest tree.",
        invariants: [
            "The subproblems in the queue have pairwise disjoint sets of spanning trees.",
            "Every not-yet-output spanning tree belongs to exactly one queued or future child subproblem.",
            "The head of the queue has the smallest possible weight among all unoutput trees.",
            "Forced edges are acyclic, otherwise the subproblem is discarded as infeasible.",
        ],
        correctness:
            "After outputting a tree T from subproblem (I, X), the children partition the subproblem's remaining trees: a tree T' ≠ T differs from T at some first edge e_i outside I, so T' lies in exactly the child that forces e_0..e_{i-1} and excludes e_i. By induction the queue always contains the lightest unoutput tree, because each subproblem's constrained MST is its lightest member. Popping k times therefore yields the k lightest spanning trees.",
        complexityRationale:
            "Each popped tree spawns at most V children, and each child costs one constrained Kruskal, O(E log E) after the shared edge sort. With k pops the worst case is O(k V E log E), reported conservatively as O(k E^2 log E). The queue holds O(k V) subproblems, each storing O(E) edge indices.",
        uses: [
            "Finding backup network topologies with near-minimal cost",
            "Sensitivity studies around the MST optimum",
            "Enumeration in matroid and combinatorial optimization",
        ],
        references: [
            "Lawler, A Procedure for Computing the K Best Solutions to Discrete Optimization Problems, Management Science (1972)",
            "Eppstein, Finding the k Smallest Spanning Trees, SWAT (1992)",
        ],
        workedExample:
            "On a triangle A–B(1), B–C(2), A–C(3), the MST is A–B, B–C with weight 3. Its first child forces A–B and forbids B–C, giving A–B, A–C with weight 4. The second child forbids A–B, giving B–C, A–C with weight 5. So the three best trees weigh 3, 4, 5.",
    },
};

export default module;
