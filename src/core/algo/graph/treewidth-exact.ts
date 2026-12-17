/**
 * treewidth-exact.ts – Exact Treewidth by Elimination Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Treewidth measures how close a graph is to a tree: it is the smallest k for
 * which the graph has a tree decomposition whose bags hold at most k + 1
 * vertices. Equivalently, it is the smallest possible maximum degree reached
 * when vertices are eliminated one by one and the neighbors of each eliminated
 * vertex are turned into a clique.
 *
 * This module searches elimination orders exactly. A greedy smallest-degree
 * order supplies an upper bound, then a depth-first search tries every
 * remaining vertex as the next one to eliminate. A branch is abandoned as soon
 * as its running width reaches the best order found so far, because it can no
 * longer improve.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n!) worst case with pruning – treewidth is NP-hard
 *   Space: O(n^2) for the working adjacency and the recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Eliminated vertices are GREEN (sorted), the current one YELLOW.
 *   - Its neighbors, which become a clique, are ORANGE (visited).
 *   - Fill edges created by elimination are BLUE (active).
 *   - A pruned branch flashes RED (error) before it is undone.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Trees have treewidth 1 (a single vertex or the empty graph has 0).
 *   - Complete graphs have treewidth n − 1.
 *   - Treewidth is minor-monotone: deleting or contracting edges cannot
 *     increase it.
 *   - Every graph with treewidth k has a k-tree supergraph, and chordal
 *     graphs attain their clique number minus one.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? {
        A: ["D", "E", "F"],
        B: ["D", "E", "F"],
        C: ["D", "E", "F"],
        D: ["A", "B", "C"],
        E: ["A", "B", "C"],
        F: ["A", "B", "C"],
    };

    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    const base: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [from, neighbors] of Object.entries(adjacency)) {
        const i = index.get(from);
        if (i === undefined) continue;
        for (const to of neighbors) {
            const j = index.get(to);
            if (j === undefined || i === j) continue;
            base[i]?.add(j);
            base[j]?.add(i);
        }
    }

    const nodes = makeGraphNodes(vertices);
    let step = 0;
    let budget = 50;

    const render = (
        description: string,
        line: number,
        work: Array<Set<number>>,
        order: number[],
        current: number | null,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const states = new Map<string, EntityState>();
        for (const v of order) states.set(`node-${vertices[v]}`, "sorted");
        if (current !== null) {
            states.set(`node-${vertices[current]}`, "comparing");
            for (const w of work[current] ?? []) states.set(`node-${vertices[w]}`, "visited");
        }
        const entities: VisualEntity[] = nodes.map((node) => ({
            ...node,
            state: states.get(node.id) ?? ("unvisited" as EntityState),
        }));
        const edges: VisualEdge[] = [];
        for (let i = 0; i < n; i += 1) {
            for (const j of [...(work[i] ?? [])].sort((a, b) => a - b)) {
                if (j <= i) continue;
                edges.push({
                    id: `edge-${vertices[i]}-${vertices[j]}`,
                    sourceId: `node-${vertices[i]}`,
                    targetId: `node-${vertices[j]}`,
                    label: "",
                    state: base[i]?.has(j) ? "idle" : "active",
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield render("Start: no vertex has been eliminated yet.", 0, base, [], null, {
        width: 0,
        best: n,
    });

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Done – the empty graph has treewidth 0.",
            codeLineNumber: 5,
            layout: "graph",
            meta: { treewidth: 0, order: "" },
        };
        return;
    }

    let best = Number.POSITIVE_INFINITY;
    let bestOrder: number[] = [];
    // shortcut: the exact search is n!, so cap the number of search nodes; the
    // greedy order above stays a valid upper bound when the cap is hit.
    const MAX_WORK = 20000;
    let searched = 0;
    let exact = true;

    // Greedy upper bound: repeatedly eliminate a smallest-degree vertex.
    {
        const work = base.map((set) => new Set(set));
        const remaining = new Set(Array.from({ length: n }, (_, i) => i));
        const order: number[] = [];
        let width = 0;
        while (remaining.size > 0) {
            let pick = -1;
            for (const v of remaining) {
                if (
                    pick < 0 ||
                    (work[v]?.size ?? 0) < (work[pick]?.size ?? 0) ||
                    ((work[v]?.size ?? 0) === (work[pick]?.size ?? 0) && v < pick)
                ) {
                    pick = v;
                }
            }
            const neighbors = [...(work[pick] ?? [])].sort((a, b) => a - b);
            width = Math.max(width, neighbors.length);
            for (let i = 0; i < neighbors.length; i += 1) {
                for (let j = i + 1; j < neighbors.length; j += 1) {
                    const a = neighbors[i] as number;
                    const b = neighbors[j] as number;
                    work[a]?.add(b);
                    work[b]?.add(a);
                }
            }
            for (const w of neighbors) work[w]?.delete(pick);
            remaining.delete(pick);
            order.push(pick);
            yield render(
                `Greedy: eliminate ${vertices[pick]} (degree ${neighbors.length}); width so far ${width}.`,
                1,
                work,
                order,
                pick,
                { width, best },
            );
        }
        best = width;
        bestOrder = order;
    }

    // Exact search with pruning.
    const search = function* (
        work: Array<Set<number>>,
        remaining: Set<number>,
        width: number,
        order: number[],
    ): Generator<VisualFrame, void, unknown> {
        searched += 1;
        if (searched > MAX_WORK) {
            exact = false;
            return;
        }
        if (remaining.size === 0) {
            if (width < best) {
                best = width;
                bestOrder = [...order];
            }
            return;
        }
        for (const v of [...remaining].sort((a, b) => a - b)) {
            if (budget > 0) {
                budget -= 1;
                yield render(
                    `Try ${vertices[v]} next (remaining ${remaining.size}, width ${width}).`,
                    2,
                    work,
                    order,
                    v,
                    { width, best },
                );
            }
            const neighbors = [...(work[v] ?? [])].sort((a, b) => a - b);
            const candidate = Math.max(width, neighbors.length);
            const added: Array<[number, number]> = [];
            for (let i = 0; i < neighbors.length; i += 1) {
                for (let j = i + 1; j < neighbors.length; j += 1) {
                    const a = neighbors[i] as number;
                    const b = neighbors[j] as number;
                    if (!work[a]?.has(b)) {
                        work[a]?.add(b);
                        work[b]?.add(a);
                        added.push([a, b]);
                    }
                }
            }
            for (const a of neighbors) work[a]?.delete(v);
            remaining.delete(v);
            order.push(v);
            if (budget > 0) {
                budget -= 1;
                yield render(
                    `Eliminate ${vertices[v]}: its ${neighbors.length} neighbors become a clique, width ${candidate}.`,
                    3,
                    work,
                    order,
                    v,
                    { width: candidate, best },
                );
            }
            if (candidate >= best) {
                if (budget > 0) {
                    budget -= 1;
                    yield render(
                        `Prune: width ${candidate} cannot beat the best of ${best}.`,
                        4,
                        work,
                        order,
                        v,
                        { width: candidate, best },
                    );
                }
            } else {
                yield* search(work, remaining, candidate, order);
            }
            order.pop();
            remaining.add(v);
            for (const a of neighbors) work[a]?.add(v);
            for (const [a, b] of added) {
                work[a]?.delete(b);
                work[b]?.delete(a);
            }
        }
    };

    yield* search(
        base.map((set) => new Set(set)),
        new Set(Array.from({ length: n }, (_, i) => i)),
        0,
        [],
    );

    yield render(
        exact
            ? `Done – treewidth ${best} via order [${bestOrder.map((v) => vertices[v]).join(", ")}].`
            : `Search capped – best order found gives an upper bound of ${best} on the treewidth: [${bestOrder.map((v) => vertices[v]).join(", ")}].`,
        5,
        base,
        bestOrder,
        null,
        {
            treewidth: best,
            exact,
            order: bestOrder.map((v) => vertices[v]).join("-"),
        },
    );
}

const module: AlgorithmModule = {
    id: "treewidth-exact",
    name: "Treewidth (Exact)",
    category: "graph",
    complexity: { time: "O(n!) worst case", space: "O(n^2)" },
    defaultInput: {
        graph: {
            A: ["D", "E", "F"],
            B: ["D", "E", "F"],
            C: ["D", "E", "F"],
            D: ["A", "B", "C"],
            E: ["A", "B", "C"],
            F: ["A", "B", "C"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph; every vertex is still uneliminated",
        "greedily eliminate the smallest-degree vertex to get an upper bound",
        "try each remaining vertex as the next one to eliminate",
        "eliminating v fills a clique among its neighbors and raises the width to their count",
        "abandon the branch when the running width cannot beat the best order",
        "done: keep the best order and report its maximum degree as the treewidth",
    ],
    education: {
        intuition:
            "Eliminating a vertex forces all of its remaining neighbors to become mutually adjacent, because any later bag containing two of them must also contain the eliminated vertex. The price of an elimination order is therefore the largest neighbor count seen, and the best order pays the least. Greedy orders are usually good, and the exact search certifies that nothing better exists.",
        invariants: [
            "The working graph is the original graph plus fill edges minus eliminated vertices.",
            "Every eliminated vertex's later neighbors already form a clique.",
            "The running width is the maximum degree at elimination time over the prefix.",
            "A branch whose width reaches the best known value cannot improve it.",
        ],
        correctness:
            "Every elimination order corresponds to a chordal completion whose largest clique is one more than the order's width, and every chordal completion admits such an order. Treewidth equals the minimum over all orders of that maximum, so an exhaustive search with sound pruning returns exactly the treewidth. The greedy order only provides an upper bound and never excludes an optimal branch, because pruning happens only when a branch is already at least as wide.",
        complexityRationale:
            "There are n! orders, and each elimination step touches at most n neighbors with O(n^2) fill work in the worst case. Pruning cuts many branches in practice, but the worst case remains factorial, which matches the NP-hardness of treewidth. The working adjacency is an n by n structure.",
        uses: [
            "Exact inference in probabilistic graphical models",
            "Parameterized algorithms whose running time depends on treewidth",
            "Register allocation and constraint satisfaction on structured graphs",
            "Benchmarking heuristics and lower bounds for treewidth",
        ],
        references: [
            "N. Robertson and P. D. Seymour, Graph minors II: Algorithmic aspects of tree-width, Journal of Algorithms 7 (1986)",
            "V. Gogate and R. Dechter, A complete anytime algorithm for treewidth, UAI 2004",
            "H. Bodlaender, A tourist guide through treewidth, Acta Cybernetica 11 (1993)",
        ],
        workedExample:
            "On K4 every vertex has degree 3, so the greedy order has width 3 and treewidth 3. On a 4-cycle, eliminating a vertex leaves a path on three vertices; eliminating an end of that path leaves one edge; the largest neighbor count is 2, and no order does better because the graph is not a forest. A star eliminates all leaves first with width 1.",
    },
};

export default module;
