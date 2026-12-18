/**
 * shortest-path-with-coupons.ts – Shortest Path with a Budget of Coupons
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A traveler holds K coupons and each coupon makes one edge traversal free.
 * The cheapest route depends on where the coupons are spent, so a plain
 * distance per vertex is not enough: the same vertex has a different cost
 * depending on how many coupons were already used.
 *
 * The fix is state-space expansion. A state is the pair (vertex, coupons used)
 * and a coupon either pays for the next edge or is saved for a cheaper place.
 * Dijkstra's algorithm then runs over those states, and the answer is the
 * cheapest target state over every coupon count.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((K+1) · (V + E) log((K+1) · V)) with a heap
 *   Space: O((K+1) · V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The graph vertices are circles; the extracted state's vertex is YELLOW.
 *   - Settled vertices are GREEN; the final route is CYAN.
 *   - The edge being relaxed is BLUE.
 *   - meta.distances holds the best cost per (vertex, coupons) state.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - More coupons can only lower the cost: a coupon may always be ignored.
 *   - With K = 0 the algorithm is exactly ordinary Dijkstra.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

interface CouponInput {
    graph?: Record<string, Array<[string, number]>>;
    start?: string;
    target?: string;
    coupons?: number;
}

const DEFAULT_GRAPH: Record<string, Array<[string, number]>> = {
    A: [
        ["B", 2],
        ["C", 5],
    ],
    B: [
        ["C", 1],
        ["D", 4],
    ],
    C: [
        ["D", 1],
        ["E", 6],
    ],
    D: [["E", 2]],
    E: [],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CouponInput | null) ?? {};
    const graph = task.graph ?? DEFAULT_GRAPH;
    const start = task.start ?? "A";
    const target = task.target ?? "E";
    const maxCoupons = Math.max(0, Math.min(6, Math.floor(task.coupons ?? 1)));

    const vertices = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((neighbors) => neighbors.map(([v]) => v)),
        ]),
    ];
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const stateKey = (vertex: string, used: number): string => `${vertex}|${used}`;
    const dist = new Map<string, number>();
    const previous = new Map<string, string>();
    for (const vertex of vertices) {
        for (let used = 0; used <= maxCoupons; used += 1) {
            dist.set(stateKey(vertex, used), Infinity);
        }
    }
    dist.set(stateKey(start, 0), 0);

    const settled = new Set<string>();
    const open = new Set<string>([stateKey(start, 0)]);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            settled: settled.size,
            coupons: maxCoupons,
            ...meta,
        },
    });

    const stateTable = (): Record<string, MetaValue> => {
        const table: Record<string, MetaValue> = {};
        for (const vertex of vertices) {
            for (let used = 0; used <= maxCoupons; used += 1) {
                const value = dist.get(stateKey(vertex, used)) ?? Infinity;
                if (Number.isFinite(value)) table[stateKey(vertex, used)] = value;
            }
        }
        return table;
    };

    const resetEdgeStates = (): void => {
        for (const edge of edges) edge.state = "idle";
    };

    yield snap(
        `Shortest path from ${start} to ${target} with ${maxCoupons} coupon(s): each (vertex, coupons used) state starts at infinity except (${start}, 0) = 0.`,
        0,
        { distances: stateTable() },
    );
    step += 1;

    let bestTarget: string | undefined;

    while (open.size > 0) {
        let current = "";
        let best = Infinity;
        for (const key of open) {
            const value = dist.get(key) ?? Infinity;
            if (value < best) {
                best = value;
                current = key;
            }
        }
        if (current === "") break;
        open.delete(current);
        settled.add(current);
        const [vertex = "", usedText = "0"] = current.split("|");
        const used = Number(usedText);

        for (const edge of edges) edge.state = "idle";
        const active = nodeById.get(`node-${vertex}`);
        if (active) active.state = "comparing";

        yield snap(
            `Extract (${vertex}, ${used} coupon${used === 1 ? "" : "s"} used) at cost ${best}.`,
            1,
            { state: current, distance: best, used, distances: stateTable() },
        );
        step += 1;

        if (vertex === target) {
            bestTarget = current;
            yield snap(
                `Reached target ${target} at cost ${best}; no unsettled state can beat it, so this is optimal.`,
                2,
                { state: current, distance: best, used },
            );
            step += 1;
            break;
        }

        for (const [neighbor, weight] of graph[vertex] ?? []) {
            const relax = (nextUsed: number, cost: number): VisualFrame | null => {
                const nextKey = stateKey(neighbor, nextUsed);
                if (cost >= (dist.get(nextKey) ?? Infinity)) return null;
                dist.set(nextKey, cost);
                previous.set(nextKey, current);
                open.add(nextKey);
                for (const edge of edges) edge.state = "idle";
                const edge = edges.find(
                    (candidate) =>
                        candidate.sourceId === `node-${vertex}` &&
                        candidate.targetId === `node-${neighbor}`,
                );
                if (edge) edge.state = "active";
                const node = nodeById.get(`node-${neighbor}`);
                if (node) node.state = "visited";
                return snap(
                    `${nextUsed > used ? "Spend a coupon:" : "Pay the edge:"} ${vertex} → ${neighbor} (weight ${weight}) gives (${neighbor}, ${nextUsed}) = ${cost}.`,
                    nextUsed > used ? 4 : 3,
                    {
                        from: current,
                        to: nextKey,
                        distance: cost,
                        used: nextUsed,
                        distances: stateTable(),
                    },
                );
            };

            const paid = relax(used, best + weight);
            if (paid) {
                yield paid;
                step += 1;
            }

            if (used < maxCoupons) {
                const free = relax(used + 1, best);
                if (free) {
                    yield free;
                    step += 1;
                }
            }
        }
    }

    yield snap(`Every extractable state is settled; no distance can improve further.`, 5, {
        distances: stateTable(),
    });
    step += 1;

    const pathStates: string[] = [];
    const pathVertices: string[] = [];
    const pathEdges: string[] = [];
    if (bestTarget !== undefined) {
        let cursor: string | undefined = bestTarget;
        while (cursor !== undefined) {
            pathStates.push(cursor);
            const [vertex = ""] = cursor.split("|");
            pathVertices.push(vertex);
            const parent = previous.get(cursor);
            if (parent !== undefined) {
                const [parentVertex = ""] = parent.split("|");
                pathEdges.push(`edge-${parentVertex}-${vertex}`);
            }
            cursor = parent;
        }
        pathVertices.reverse();
        pathStates.reverse();
    }

    for (const edge of edges) {
        edge.state = pathEdges.includes(edge.id) ? "path" : "idle";
    }
    for (const node of nodes) {
        node.state = pathVertices.includes(node.label) ? "sorted" : "idle";
    }

    const finalCost = bestTarget === undefined ? Infinity : (dist.get(bestTarget) ?? Infinity);
    const finalUsed = bestTarget === undefined ? 0 : Number(bestTarget.split("|")[1] ?? 0);

    yield snap(
        bestTarget === undefined
            ? `${target} is unreachable from ${start} even with ${maxCoupons} coupon(s).`
            : `Done: the cheapest route ${pathVertices.join(" → ")} costs ${finalCost} after spending ${finalUsed} coupon(s).`,
        6,
        {
            distance: finalCost,
            couponsUsed: finalUsed,
            path: pathVertices.join("→"),
            states: pathStates,
            distances: stateTable(),
        },
    );
}

const module: AlgorithmModule = {
    id: "shortest-path-with-coupons",
    name: "Shortest Path with Coupons",
    category: "shortest-path",
    complexity: { time: "O((K+1)(V+E) log((K+1)V))", space: "O((K+1)V)" },
    defaultInput: { graph: DEFAULT_GRAPH, start: "A", target: "E", coupons: 1 },
    visualType: "graph",
    run,
    pseudocode: [
        "dist[start][0] ← 0; every other (vertex, coupons used) state is ∞",
        "repeat: extract the unsettled state with the smallest distance",
        "if its vertex is the target, stop: the distance is optimal",
        "for each edge v→u of weight w: relax (u, c) to dist + w",
        "if c < K: also relax (u, c+1), spending one coupon",
        "settle the extracted state and continue",
        "done: reconstruct the route from the best target state",
    ],
    education: {
        intuition:
            "A coupon is a resource, so the cheapest way to a vertex depends on how many coupons are already gone. Tracking the pair (vertex, coupons used) turns that dependence into an ordinary graph, and Dijkstra solves it. The coupon choice is made implicitly: the algorithm compares paying the edge against spending a coupon and keeps whichever state is cheaper later.",
        invariants: [
            "dist[v][c] is the cheapest known cost to reach v using exactly c coupons.",
            "Every unsettled state has cost at least the cost of the extracted state.",
            "A settled state's distance never changes again.",
        ],
        correctness:
            "The expanded graph has one node per (vertex, coupon count) pair. Paying an edge moves to the same coupon count with cost plus the weight, and spending a coupon moves to count plus one with the same cost. Every walk in the original graph corresponds to exactly one walk in the expanded graph with the same cost and coupon use, and vice versa. Dijkstra's algorithm on a graph with nonnegative weights returns exact shortest distances, so the cheapest target state is the true optimum; taking the minimum over coupon counts cannot miss a better route.",
        complexityRationale:
            "There are (K+1)·V states and each original edge produces at most two expanded edges, so O((K+1)·E) relaxations. A binary heap makes each extraction and decrease-key logarithmic, giving O((K+1)(V+E) log((K+1)V)) time. Distances, predecessors, and the open set store one entry per state, O((K+1)·V) space.",
        uses: [
            "Route planning with a limited number of toll waivers or free transfers",
            "Network retransmission budgets where some hops are free",
            "A clean introduction to resource-constrained shortest paths",
        ],
        references: [
            "E. W. Dijkstra, A Note on Two Problems in Connexion with Graphs, Numerische Mathematik 1959",
            "Ahuja, Magnanti, and Orlin, Network Flows: Theory, Algorithms, and Applications, 1993",
        ],
        workedExample:
            "On A→B (2), B→C (1), C→E (6), D→E (2), with one coupon, the plain route A-B-C-E costs 9. Spending the coupon on C→E makes the last hop free, so A-B-C-E costs 3; the state (E, 1) therefore wins over (E, 0).",
    },
};

export default module;
