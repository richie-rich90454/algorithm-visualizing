/**
 * energy-game.ts – Energy Games by Value Iteration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An energy game is played on a finite directed graph whose edges carry integer
 * weights. Max owns some vertices, Min owns the rest. A token starts with some
 * energy, and the owner of the current vertex picks an outgoing edge, which
 * changes the energy by the edge weight. Max wants to keep the energy
 * nonnegative forever; Min wants to drive it below zero.
 *
 * Energy games are memoryless determined, and the least initial energy Max
 * needs at a vertex is the least fixed point of two local rules. At a Max
 * vertex he takes the cheapest outgoing edge; at a Min vertex she picks the
 * worst one for him. Each edge costs max(0, value(successor) - weight). Values
 * that keep growing are capped and reported as infinite.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * E) for R rounds until the values stabilize
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being updated is YELLOW (comparing).
 *   - Max vertices are BLUE (active); Min vertices are GRAY (visited).
 *   - Vertices whose value reached the cap are RED (error).
 *   - The chosen edge is highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - With unlimited credit Max can always survive, so the value is at most
 *     the cap; the cap marks vertices where no finite credit suffices.
 *   - A positive cycle that Max can force gives a finite value.
 *   - A negative cycle that Min can force gives an infinite value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "./graph-util";

type WeightedAdjacency = Record<string, Array<[string, number]>>;

interface Task {
    graph?: WeightedAdjacency;
    max?: string[];
}

const DEFAULT_GRAPH: WeightedAdjacency = {
    A: [
        ["B", 1],
        ["C", 0],
    ],
    B: [["B", -1]],
    C: [["A", 1]],
    D: [
        ["A", -2],
        ["E", 0],
    ],
    E: [["D", 0]],
};

const DEFAULT_MAX = ["A", "B", "E"];
const MAX_VERTICES = 16;
const MAX_FRAMES = 650;

function normalize(input: unknown): { adjacency: WeightedAdjacency; max: Set<string> } {
    const task = (input as Task | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = new Set<string>(Object.keys(source));
    for (const targets of Object.values(source)) for (const [w] of targets) labels.add(w);
    const adjacency: WeightedAdjacency = {};
    for (const label of [...labels].sort()) adjacency[label] = [];
    for (const [u, targets] of Object.entries(source)) {
        if (!adjacency[u]) continue;
        for (const [w, weight] of targets) {
            if (adjacency[w] && typeof weight === "number" && Number.isFinite(weight)) {
                adjacency[u].push([w, Math.trunc(weight)]);
            }
        }
        adjacency[u].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    }
    const maxList = Array.isArray(task.max)
        ? task.max.filter((v) => typeof v === "string")
        : DEFAULT_MAX;
    const max = new Set(maxList.filter((v) => adjacency[v] !== undefined));
    return { adjacency, max };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { adjacency, max } = normalize(input);
    const vertices = Object.keys(adjacency);
    const nodes = makeGraphNodes(vertices);
    const baseEdges = makeWeightedEdges(adjacency);
    const n = vertices.length;
    let maxAbs = 0;
    for (const targets of Object.values(adjacency)) {
        for (const [, weight] of targets) maxAbs = Math.max(maxAbs, Math.abs(weight));
    }
    const INF = (n + 2) * maxAbs + 1;
    const value = new Map<string, number>(vertices.map((v) => [v, 0]));
    let step = 0;
    let round = 0;
    let current: string | null = null;
    let activeEdge: [string, string] | null = null;

    const isMax = (v: string): boolean => max.has(v);

    const valueLabel = (v: string): string => {
        const val = value.get(v) ?? 0;
        return val >= INF ? "inf" : String(val);
    };

    const valueMeta = (): MetaValue => {
        const out: Record<string, MetaValue> = {};
        for (const v of vertices) out[v] = valueLabel(v);
        return out;
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        options: { final?: boolean; meta?: Record<string, MetaValue> } = {},
    ): VisualFrame => {
        const stateOf = (label: string): EntityState => {
            const val = value.get(label) ?? 0;
            if (options.final) return val >= INF ? "highlight" : "sorted";
            if (val >= INF) return "error";
            if (label === current) return "comparing";
            return isMax(label) ? "active" : "visited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                label: `${node.label}:${valueLabel(node.label)}`,
                metadata: { ...node.metadata, owner: isMax(node.label) ? "max" : "min" },
                state: stateOf(node.label),
            })),
            edges: baseEdges.map((edge) => {
                const u = String(edge.sourceId).replace("node-", "");
                const v = String(edge.targetId).replace("node-", "");
                const active = activeEdge !== null && activeEdge[0] === u && activeEdge[1] === v;
                return { ...edge, state: active ? "active" : "idle" };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                round,
                values: valueMeta(),
                infinite: vertices.filter((v) => (value.get(v) ?? 0) >= INF).length,
                ...options.meta,
            },
        };
    };

    const evaluate = (
        v: string,
    ): { next: string; weight: number; cost: number; nextValue: number } => {
        const targets = adjacency[v];
        if (targets.length === 0) {
            // No move: Max cannot guarantee survival, while Min has nothing to play.
            return isMax(v)
                ? { next: "", weight: 0, cost: INF, nextValue: INF }
                : { next: "", weight: 0, cost: 0, nextValue: 0 };
        }
        let bestTarget = targets[0][0];
        let bestWeight = targets[0][1];
        let bestCost = Math.max(0, (value.get(bestTarget) ?? 0) - bestWeight);
        for (const [w, weight] of targets) {
            const cost = Math.max(0, (value.get(w) ?? 0) - weight);
            if (isMax(v) ? cost < bestCost : cost > bestCost) {
                bestTarget = w;
                bestWeight = weight;
                bestCost = cost;
            }
        }
        return {
            next: bestTarget,
            weight: bestWeight,
            cost: bestCost,
            nextValue: Math.min(bestCost, INF),
        };
    };

    yield snap(
        "Start with every vertex at energy 0; the rules grow the least required energies.",
        0,
        { meta: { vertices: n, maxVertices: [...max].sort() } },
    );

    if (n > MAX_VERTICES) {
        yield snap(`Input has ${n} vertices; the exact game is capped at ${MAX_VERTICES}.`, 4);
        return;
    }

    const maxRounds = n * INF + 5;
    let changed = true;
    while (changed && round < maxRounds) {
        round += 1;
        changed = false;
        let costShown = false;
        if (step < MAX_FRAMES) {
            yield snap(`Round ${round}: recompute every vertex until nothing changes.`, 1);
        }
        for (const v of vertices) {
            current = v;
            const result = evaluate(v);
            activeEdge = result.next ? [v, result.next] : null;
            const old = value.get(v) ?? 0;
            if (!costShown && result.cost !== 0 && step < MAX_FRAMES) {
                costShown = true;
                yield snap(
                    `Edge ${v} -> ${result.next} costs max(0, ${valueLabel(result.next)} - (${result.weight})) = ${result.cost}.`,
                    3,
                    { meta: { vertex: v, edge: `${v}->${result.next}`, cost: result.cost } },
                );
            }
            if (result.nextValue !== old) {
                value.set(v, result.nextValue);
                changed = true;
                if (step < MAX_FRAMES) {
                    if (result.nextValue >= INF && old < INF) {
                        yield snap(
                            `${v} reached the cap ${INF}; no finite credit lets Max survive there, so mark it infinite.`,
                            3,
                            {
                                meta: {
                                    vertex: v,
                                    edge: `${v}->${result.next}`,
                                    from: old,
                                    to: "inf",
                                },
                            },
                        );
                    } else {
                        yield snap(
                            isMax(v)
                                ? `Max at ${v} takes its cheapest edge ${v} -> ${result.next}: ${old} becomes ${valueLabel(v)}.`
                                : `Min at ${v} takes the worst edge ${v} -> ${result.next}: ${old} becomes ${valueLabel(v)}.`,
                            isMax(v) ? 2 : 2,
                            {
                                meta: {
                                    vertex: v,
                                    edge: `${v}->${result.next}`,
                                    from: old,
                                    to: valueLabel(v),
                                },
                            },
                        );
                    }
                }
            }
        }
        current = null;
        activeEdge = null;
        if (step < MAX_FRAMES) {
            yield snap(
                `Round ${round} wrote [${vertices.map((v) => `${v}:${valueLabel(v)}`).join(", ")}].`,
                1,
            );
        }
    }

    yield snap(
        `Done: required energies are [${vertices.map((v) => `${v}:${valueLabel(v)}`).join(", ")}].`,
        4,
        { final: true },
    );
}

const module: AlgorithmModule = {
    id: "energy-game",
    name: "Energy Game",
    category: "graph",
    complexity: { time: "O(R · E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH, max: DEFAULT_MAX },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize every vertex's required energy to 0",
        "repeat until no value changes, writing the new values each round",
        "for a Max vertex take the cheapest outgoing edge; for a Min vertex the worst",
        "an edge costs max(0, successor value minus its weight), capped at infinity when it keeps growing",
        "done: each value is the least initial energy to survive",
    ],
    education: {
        intuition:
            "Think of the value at a vertex as the smallest energy bank Max needs on arrival to keep playing forever. At his own vertices Max spends as little as possible, so he picks the edge with the smallest requirement after accounting for its weight. At Min's vertices she picks the edge that demands the most, so Max must be ready for the worst one. Starting from zero and applying these rules repeatedly gives the least solution, and a value that keeps rising has no finite solution at all.",
        invariants: [
            "Every value stays nonnegative.",
            "Values only increase during the iteration.",
            "Each value is at most the least fixed point of the two local rules.",
            "At stabilization, every edge satisfies value(u) + weight(u, w) >= value(w) for Max and the worst edge for Min.",
        ],
        correctness:
            "The update operator is monotone, so the increasing sequence from the all-zero vector converges to its least fixed point (or to the cap). At a fixed point, Max can always pick an edge whose weight covers the successor's value, and every Min edge is covered too, so by induction on the energy the strategy keeps the token nonnegative forever. Conversely, any strategy that survives forever gives a solution of the fixed-point inequalities by taking the largest deficit along its plays, so no smaller value can suffice. Memoryless determinacy of energy games means a fixed point captures an optimal strategy for each player.",
        complexityRationale:
            "Each round scans every vertex and its outgoing edges once, which is O(E). The number of rounds R is bounded by V times the cap, and in practice it is much smaller. Values, adjacency, and the edge list use O(V + E) space.",
        uses: [
            "Scheduling with bounded buffers and resources",
            "Verification of energy and resource-constrained systems",
            "Solving mean-payoff games by binary search on the value",
        ],
        references: [
            "Brim, Chaloupka, Doyen, Gentilini, and Raskin, Faster algorithms for mean-payoff games (2011)",
            "Chatterjee, Henzinger, and Jurdzinski, Energy games (2004)",
            "Karp, A characterization of the minimum cycle mean in a digraph (1978)",
        ],
        workedExample:
            "With Max owning A, B, E and Min owning C, D, the edge B -> B of weight -1 makes B's value grow by one every round until the cap, so B is infinite. The pair D <-> E of weight 0 plus D -> A of weight -2 settles D and E at 2, because D must be ready to lose 2 and E can return the token for free. A can always move to C, whose edge back to A gains 1, so A needs nothing and stays at 0.",
    },
};

export default module;
