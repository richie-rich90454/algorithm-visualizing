/**
 * minimum-fill-in-exact.ts - Minimum Fill-In by Elimination Orders
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A chordal graph has no induced cycle of length four or more. Adding edges
 * to make a graph chordal is called a chordal completion, and the smallest
 * number of added edges is the minimum fill-in. Eliminating a vertex v means
 * making its remaining neighbors a clique: every missing neighbor pair becomes
 * a fill edge. Any elimination order produces a chordal completion, and every
 * chordal completion has a perfect elimination order, so searching all orders
 * and keeping the cheapest is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n!) for n vertices, pruned by the incumbent
 *   Space: O(n^2) for the adjacency sets and recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being eliminated is YELLOW (comparing).
 *   - Its remaining neighbors are ORANGE (active).
 *   - Fill edges just added are BLUE (active); eliminated vertices are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Trees and cliques need no fill edges.
 *   - The best order is a perfect elimination order of the completed graph.
 *   - Adding fill edges never removes an original edge.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Task = { graph?: Record<string, string[]> };

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;
    // shortcut: the search over elimination orders is n!, so only the first 8 vertices are
    // searched; lift this when the engine can stream unbounded frames.
    const allLabels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const labels = allLabels.slice(0, 8);
    const adj = new Map<string, Set<string>>(labels.map((l) => [l, new Set<string>()]));
    for (const [u, targets] of Object.entries(raw)) {
        for (const v of targets) {
            if (!adj.has(u) || !adj.has(v) || u === v) continue;
            adj.get(u)?.add(v);
            adj.get(v)?.add(u);
        }
    }

    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);

    let step = 0;
    let remaining: string[] = [...labels];
    let current = "";
    let neighbors: string[] = [];
    let fillLog: string[] = [];
    let finalFills: string[] = [];

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = String(node.value);
            const state: EntityState =
                id === current
                    ? "comparing"
                    : neighbors.includes(id)
                      ? "active"
                      : remaining.includes(id)
                        ? "unvisited"
                        : "sorted";
            node.state = state;
        }
        const edges: VisualEdge[] = [];
        const shown = new Set<string>();
        for (const [u, set] of adj) {
            for (const v of set) {
                const key = [u, v].sort().join("|");
                if (shown.has(key)) continue;
                shown.add(key);
                const isFill = fillLog.includes(key);
                edges.push({
                    id: `edge-${key.split("|").join("-")}`,
                    sourceId: `node-${key.split("|")[0]}`,
                    targetId: `node-${key.split("|")[1]}`,
                    label: "",
                    state: isFill ? "active" : "idle",
                    directed: false,
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Searching elimination orders for a chordal completion of ${labels.length} vertex(es).`,
        0,
        { vertices: labels.length, fill: 0, best: -1 },
    );

    if (allLabels.length > labels.length) {
        yield snap(
            `Input has ${allLabels.length} vertices; the exact order search is capped at ${labels.length}, so the minimum fill-in is undecided.`,
            9,
            { fill: "undecided", capped: true, bestOrder: "", fillEdges: [] },
        );
        return;
    }

    if (labels.length === 0) {
        yield snap("Empty graph: no fill edge is needed.", 9, {
            fill: 0,
            bestOrder: "",
            fillEdges: [],
        });
        return;
    }

    let best = Infinity;
    let bestOrder: string[] = [];
    let bestFills: string[] = [];
    let pruneShown = false;
    let improvementFrames = 0;
    const order: string[] = [];

    function* search(
        rest: string[],
        cost: number,
        trace: boolean,
    ): Generator<VisualFrame, void, unknown> {
        if (cost >= best) {
            if (!pruneShown) {
                pruneShown = true;
                remaining = [...rest];
                yield snap(`Cost ${cost} cannot beat the best ${best}; prune this branch.`, 2, {
                    fill: cost,
                    best,
                });
            }
            return;
        }
        if (rest.length === 0) {
            if (cost < best) {
                best = cost;
                bestOrder = [...order];
                bestFills = [...fillLog];
                if (improvementFrames < 25) {
                    improvementFrames += 1;
                    remaining = [];
                    yield snap(
                        `Complete order ${order.join(" -> ")} needs ${cost} fill edge(s).`,
                        1,
                        { fill: cost, best, order: order.join(",") },
                    );
                }
            }
            return;
        }

        for (let i = 0; i < rest.length; i += 1) {
            const v = rest[i] as string;
            const next = rest.filter((x) => x !== v);
            const ngb = next.filter((x) => adj.get(v)?.has(x));
            const missing: Array<[string, string]> = [];
            for (let a = 0; a < ngb.length; a += 1) {
                for (let b = a + 1; b < ngb.length; b += 1) {
                    const x = ngb[a] as string;
                    const y = ngb[b] as string;
                    if (!adj.get(x)?.has(y)) missing.push([x, y]);
                }
            }

            for (const [x, y] of missing) {
                adj.get(x)?.add(y);
                adj.get(y)?.add(x);
                fillLog.push([x, y].sort().join("|"));
            }
            order.push(v);
            remaining = [...next];
            neighbors = ngb;
            current = v;

            const traced = trace && i === 0;
            if (traced) {
                yield snap(`Choose ${v} to eliminate next.`, 3, {
                    vertex: v,
                    depth: order.length,
                    fill: cost + missing.length,
                    best,
                });
                yield snap(`Remaining neighbors of ${v}: {${ngb.join(", ")}}.`, 4, {
                    vertex: v,
                    neighbors: ngb.join(","),
                    best,
                });
                yield snap(
                    missing.length === 0
                        ? `The neighbors of ${v} already form a clique.`
                        : `Add fill edges ${missing.map(([x, y]) => `${x}-${y}`).join(", ")}.`,
                    5,
                    { vertex: v, added: missing.length, fill: cost + missing.length, best },
                );
                yield snap(`Eliminate ${v} and recurse on ${next.length} vertex(es).`, 6, {
                    vertex: v,
                    remaining: next.join(","),
                    best,
                });
            }

            yield* search(next, cost + missing.length, traced);

            order.pop();
            for (let m = missing.length - 1; m >= 0; m -= 1) {
                const [x, y] = missing[m] as [string, string];
                adj.get(x)?.delete(y);
                adj.get(y)?.delete(x);
                fillLog.pop();
            }

            if (traced) {
                remaining = [...rest];
                neighbors = ngb;
                current = v;
                yield snap(`Undo ${v} and its ${missing.length} fill edge(s).`, 7, {
                    vertex: v,
                    fill: cost,
                    best,
                });
            }
        }
    }

    yield* search([...labels], 0, true);

    remaining = [];
    current = "";
    neighbors = [];
    fillLog = [...bestFills];
    finalFills = [...bestFills];
    yield snap(
        `Every order was explored; the cheapest needs ${best} fill edge(s) in order ${bestOrder.join(" -> ")}.`,
        8,
        { fill: best, bestOrder: bestOrder.join(","), fillEdges: finalFills },
    );
    yield snap(
        `Done: minimum fill-in is ${best}; added edges ${finalFills.length > 0 ? finalFills.join(", ") : "none"}.`,
        9,
        { fill: best, bestOrder: bestOrder.join(","), fillEdges: finalFills },
    );
}

const module: AlgorithmModule = {
    id: "minimum-fill-in-exact",
    name: "Minimum Fill-In (Chordal Completion)",
    category: "graph",
    complexity: { time: "O(n!)", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "copy the graph and mark every vertex as remaining",
        "if no vertex remains, record the order and its fill count",
        "if the fill count so far cannot beat the best, prune",
        "choose a remaining vertex v",
        "let N be the remaining neighbors of v",
        "add a fill edge for every nonadjacent pair in N",
        "eliminate v and recurse on the remaining vertices",
        "undo the elimination and its fill edges",
        "try every vertex at every level and keep the cheapest order",
        "done: report the minimum fill count and the added edges",
    ],
    education: {
        intuition:
            "Eliminating a vertex forces all of its surviving neighbors to become mutually adjacent, because otherwise they would form an induced cycle with the eliminated vertex. The number of forced edges is the price of that vertex at that moment. Different orders expose different neighbor sets, so the problem is to find the order that forces the fewest edges overall.",
        invariants: [
            "After eliminating a prefix, every vertex in the prefix has a clique of later neighbors.",
            "The edges of the original graph are never removed; only fill edges are added.",
            "The cost of an order equals the number of fill edges it adds.",
        ],
        correctness:
            "Any elimination order yields a chordal graph: the reverse order is a perfect elimination order by construction. Conversely, every chordal supergraph has a perfect elimination order, and eliminating according to that order adds no edge outside the supergraph, so its fill cost is at most the supergraph's added edges. Minimizing over all orders therefore equals the minimum over all chordal completions.",
        complexityRationale:
            "There are n factorial elimination orders in the worst case, and each step costs O(n^2) to inspect neighbor pairs, so the bound is O(n! * n^2), written O(n!) here. The incumbent usually prunes most branches.The adjacency sets and the recursion stack use O(n^2) space.",
        uses: [
            "Sparse matrix factorization and register allocation",
            "Bayesian network triangulation for junction trees",
            "Solving sparse linear systems with minimal new nonzeros",
        ],
        references: [
            "Rose, A Graph-Theoretic Study of the Numerical Solution of Sparse Positive Definite Systems, 1973",
            "Yannakakis, Computing the Minimum Fill-in is NP-Complete, 1981",
            "Bodlaender, Fellows and Warnow, Two Strikes Against Perfect Phylogeny",
        ],
        workedExample:
            "On a 4-cycle A-B-C-D-A, eliminating A makes B and D adjacent, adding one edge. The remaining triangle needs nothing, so this order costs 1. On a 5-cycle, the first elimination adds one edge and leaves a 4-cycle, so two edges suffice.",
    },
};

export default module;
