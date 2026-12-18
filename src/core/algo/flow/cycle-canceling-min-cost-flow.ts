/**
 * cycle-canceling-min-cost-flow.ts - Cycle Canceling Min-Cost Flow.
 * Find a feasible flow of the requested value, then push flow around every
 * negative-cost residual cycle until none remains (the optimality condition).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
type E3 = { a: string; b: string; w: number };
const N = (labels: string[], st: Map<string, EntityState> = new Map()): VisualEntity[] =>
    labels.map((l) => ({
        id: `node-${l}`,
        type: "node" as const,
        label: l,
        value: l,
        state: st.get(l) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label: l },
    }));
const FR = (
    stepNumber: number,
    entities: VisualEntity[],
    edges: VisualFrame["edges"],
    description: string,
    codeLineNumber = 0,
): VisualFrame => ({
    stepNumber,
    entities,
    edges,
    description,
    codeLineNumber,
    layout: "graph",
    meta: {},
});
const ME = (
    list: E3[],
    st: Map<number, EntityState> = new Map(),
    directed = false,
): VisualFrame["edges"] =>
    list.map((e, i) => ({
        id: `edge-${i}`,
        sourceId: `node-${e.a}`,
        targetId: `node-${e.b}`,
        label: String(e.w),
        state: st.get(i) ?? "idle",
        directed,
    })) as unknown as VisualFrame["edges"];
const EMPTY = (step: number, what: string): VisualFrame => ({
    stepNumber: step,
    entities: [],
    edges: [],
    description: `Empty input - no ${what} to process.`,
    codeLineNumber: 0,
    layout: "graph",
    meta: {},
});
const isEmptyInput = (input: unknown): boolean =>
    input == null ||
    (typeof input === "object" && Object.keys(input as Record<string, unknown>).length === 0);

interface Arc {
    from: number;
    to: number;
    cap: number;
    cost: number;
    edge: number;
    forward: boolean;
}

type Edge4 = [number, number, number, number];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "network");
        return;
    }
    const d = input as { vertices?: unknown[]; edges?: unknown[][]; demand?: number };
    const verts = (Array.isArray(d.vertices) ? d.vertices : ["0", "1", "2"]).map(String);
    const edges: Edge4[] = (Array.isArray(d.edges) ? d.edges : [])
        .filter((e) => Array.isArray(e) && e.length >= 2)
        .map((e) => [
            Number(e[0]),
            Number(e[1]),
            Math.max(0, Number(e[2]) || 0),
            Number(e[3]) || 0,
        ]);
    const source = 0;
    const sink = Math.max(0, verts.length - 1);
    const demand = Math.max(0, Math.floor(Number(d.demand ?? 0)) || 0);
    const show: E3[] = edges.map(([u, v, , w]) => ({
        a: verts[u] ?? String(u),
        b: verts[v] ?? String(v),
        w,
    }));

    const arcs: Arc[][] = verts.map(() => []);
    const addArc = (
        from: number,
        to: number,
        cap: number,
        cost: number,
        edge: number,
        forward: boolean,
    ): void => {
        if (from < 0 || from >= verts.length || to < 0 || to >= verts.length) return;
        arcs[from]!.push({ from, to, cap, cost, edge, forward });
    };
    edges.forEach(([u, v, capacity, cost], i) => {
        addArc(u, v, capacity, cost, i, true);
        addArc(v, u, 0, -cost, i, false);
    });
    const flow: number[] = edges.map(() => 0);
    const minCost = (): number => flow.reduce((sum, f, i) => sum + f * (edges[i]?.[3] ?? 0), 0);
    const push = (arc: Arc, amount: number): void => {
        arc.cap -= amount;
        const reverse = (arcs[arc.to] ?? []).find(
            (x) => x.edge === arc.edge && x.forward === !arc.forward,
        );
        if (reverse) reverse.cap += amount;
        flow[arc.edge] = (flow[arc.edge] ?? 0) + (arc.forward ? amount : -amount);
    };
    const pathTo = (prev: Map<number, Arc>): Arc[] => {
        const path: Arc[] = [];
        let cur = sink;
        while (cur !== source) {
            const arc = prev.get(cur);
            if (!arc) return [];
            path.unshift(arc);
            cur = arc.from;
        }
        return path;
    };

    const states = (): Map<string, EntityState> =>
        new Map<string, EntityState>(
            verts.map((v, i) => [v, i === source ? "sorted" : i === sink ? "pivot" : "unvisited"]),
        );
    let step = 0;
    yield FR(
        step++,
        N(verts, states()),
        ME(show, new Map(), true),
        `Min-cost flow: send ${demand} unit(s) from ${verts[source]} to ${verts[sink]}.`,
        0,
    );

    // Initial feasible flow: plain augmenting paths on residual capacity.
    let delivered = 0;
    while (delivered < demand) {
        const prev = new Map<number, Arc>();
        const seen = new Set<number>([source]);
        const queue: number[] = [source];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            if (u === sink) break;
            for (const arc of arcs[u] ?? []) {
                if (arc.cap > 0 && !seen.has(arc.to)) {
                    seen.add(arc.to);
                    prev.set(arc.to, arc);
                    queue.push(arc.to);
                }
            }
        }
        if (!seen.has(sink)) break;
        const path = pathTo(prev);
        const bottleneck = Math.min(demand - delivered, ...path.map((arc) => arc.cap));
        for (const arc of path) push(arc, bottleneck);
        delivered += bottleneck;
        yield FR(
            step++,
            N(verts, states()),
            ME(show, new Map(path.map((arc) => [arc.edge, "comparing" as EntityState])), true),
            `Initial feasible flow: pushed ${bottleneck} along ${path.map((arc) => `${verts[arc.from]}→${verts[arc.to]}`).join(" → ")} (${delivered}/${demand}).`,
            1,
        );
    }
    if (delivered < demand) {
        yield FR(
            step++,
            N(verts, states()),
            ME(show, new Map(), true),
            `Only ${delivered} of ${demand} unit(s) can be routed - capacities are too small.`,
            1,
        );
    }
    yield FR(
        step++,
        N(verts, states()),
        ME(show, new Map(), true),
        `Feasible flow of value ${delivered} at cost ${minCost()}; now search for negative residual cycles.`,
        1,
    );

    const findNegativeCycle = (): Arc[] | null => {
        const dist = verts.map(() => 0);
        const parent: Array<Arc | null> = verts.map(() => null);
        let changed = -1;
        for (let round = 0; round <= verts.length; round += 1) {
            changed = -1;
            for (let u = 0; u < verts.length; u += 1) {
                for (const arc of arcs[u] ?? []) {
                    if (arc.cap > 0 && dist[u]! + arc.cost < dist[arc.to]! - 1e-9) {
                        dist[arc.to] = dist[u]! + arc.cost;
                        parent[arc.to] = arc;
                        changed = arc.to;
                    }
                }
            }
            if (changed === -1) break;
        }
        if (changed === -1) return null;
        let v = changed;
        for (let i = 0; i < verts.length; i += 1) v = parent[v]?.from ?? v;
        const cycle: Arc[] = [];
        let cur = v;
        do {
            const arc = parent[cur];
            if (!arc) return null;
            cycle.push(arc);
            cur = arc.from;
        } while (cur !== v);
        return cycle.reverse();
    };

    let canceled = 0;
    for (let guard = 0; guard < 500; guard += 1) {
        const cycle = findNegativeCycle();
        if (!cycle || cycle.length === 0) break;
        yield FR(
            step++,
            N(verts, states()),
            ME(show, new Map(cycle.map((arc) => [arc.edge, "highlight" as EntityState])), true),
            `Negative residual cycle ${cycle
                .map((arc) => `${verts[arc.from]}→${verts[arc.to]}(${arc.cost})`)
                .join(", ")}: total ${cycle.reduce((sum, arc) => sum + arc.cost, 0)} per unit.`,
            2,
        );
        const bottleneck = Math.min(...cycle.map((arc) => arc.cap));
        for (const arc of cycle) push(arc, bottleneck);
        canceled += 1;
        yield FR(
            step++,
            N(verts, states()),
            ME(show, new Map(cycle.map((arc) => [arc.edge, "sorted" as EntityState])), true),
            `Cancel: pushed ${bottleneck} around the cycle - cost is now ${minCost()}.`,
            3,
        );
    }

    yield FR(
        step++,
        N(verts, states()),
        ME(show, new Map(), true),
        `No negative residual cycle remains (Bellman-Ford clean): the flow is optimal at cost ${minCost()}.`,
        4,
    );
    yield {
        ...FR(
            step++,
            N(verts, states()),
            ME(show, new Map(), true),
            `Min-cost flow = ${minCost()}: ${delivered} unit(s) delivered after ${canceled} cycle cancellation(s).`,
            5,
        ),
        meta: { minCost: minCost(), flow: delivered },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Start with any feasible flow, then look for a directed cycle in the residual network whose total cost is negative. Pushing flow around such a cycle lowers total cost without changing the amount delivered. When no negative-cost residual cycle remains, the flow is minimum-cost.",
        invariants: [
            "Every cycle cancellation preserves flow value and feasibility.",
            "Total cost strictly decreases after each cancellation.",
            "The residual graph of a minimum-cost flow has no negative-cost directed cycle.",
        ],
        correctness:
            "A negative residual cycle means the current flow can be rerouted more cheaply while delivering the same amount, so the flow cannot be optimal. Conversely, if no negative residual cycle exists, the flow satisfies the min-cost flow optimality condition by the cycle characterization of optimal flows.",
        complexityRationale:
            "Finding a negative cycle with Bellman-Ford costs O(V E) and there can be O(V E U) cancellations for capacity magnitude U, giving the stated high polynomial bound. The residual network and predecessor arrays use O(V + E) space.",
        uses: [
            "Minimum-cost circulation and transportation problems",
            "Network flow reoptimization after a local change",
            "Teaching the cycle characterization of optimality",
        ],
        references: [
            "Ahuja, Magnanti, and Orlin, Network Flows, cycle-canceling algorithms",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, min-cost flow",
        ],
        workedExample:
            "Vertices 0,1,2 have arcs 0-1 cap 2 cost 1, 1-2 cap 2 cost 1, and 0-2 cap 2 cost 5, with demand 2. The initial feasible flow sends 2 units directly 0-2 for cost 10. The residual cycle 0 to 1 to 2 to 0 costs 1+1-5 = -3, so cancel 2 units around it: now 2 units travel 0-1-2 at cost 4 total, which is optimal.",
    },
    id: "cycle-canceling-min-cost-flow",
    name: "Cycle Canceling Min-Cost Flow",
    category: "flow",
    complexity: { time: "O(V^2 E^2 U)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["0", "1", "2"],
        edges: [
            [0, 1, 2, 1],
            [1, 2, 2, 1],
            [0, 2, 2, 5],
        ],
        demand: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the residual network with capacities and per-unit costs",
        "build an initial feasible flow of the requested value along residual paths",
        "detect a negative-cost residual cycle with Bellman-Ford",
        "cancel the cycle by pushing flow around it to lower cost",
        "repeat until no negative residual cycle remains",
        "report minimum cost flow value at optimal cost",
    ],
};
export default module;
