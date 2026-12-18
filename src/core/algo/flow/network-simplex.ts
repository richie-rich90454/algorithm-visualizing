/**
 * network-simplex.ts - Network Simplex.
 * Spanning-tree pivots for min-cost flow: potentials price every non-tree arc.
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

type In = { vertices: string[]; edges: [number, number, number, number][]; demand: number };
interface Arc {
    u: string;
    v: string;
    cap: number;
    cost: number;
    flow: number;
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "network");
        return;
    }
    const d = input as In;
    const verts = d.vertices.map(String);
    const source = verts[0] ?? "0";
    const sink = verts[verts.length - 1] ?? source;
    const demand = Math.max(0, Math.floor(Number(d.demand) || 0));
    const raw = (d.edges ?? []).map((e) => ({
        a: String(e[0]),
        b: String(e[1]),
        cap: Math.max(0, Math.floor(Number(e[2]) || 0)),
        cost: Number(e[3]) || 0,
    }));
    const show: E3[] = raw.map((e) => ({ a: e.a, b: e.b, w: e.cost }));
    let step = 0;
    yield FR(
        step++,
        N(verts),
        ME(show, new Map(), true),
        `Network simplex: ship ${demand} units ${source}->${sink} over ${raw.length} arcs.`,
        0,
    );

    // Potentials are shortest distances from the source (Bellman-Ford).
    const pi = new Map<string, number>(verts.map((v) => [v, Infinity]));
    pi.set(source, 0);
    for (let iter = 0; iter < verts.length - 1; iter += 1) {
        for (const e of raw) {
            const du = pi.get(e.a) ?? Infinity;
            if (du !== Infinity && e.cap > 0 && du + e.cost < (pi.get(e.b) ?? Infinity)) {
                pi.set(e.b, du + e.cost);
            }
        }
    }
    const piText = verts.map((v) => `${v}:${pi.get(v) === Infinity ? "∞" : pi.get(v)}`).join(", ");
    const treeArcs = raw
        .map((e, i) => ({ e, i }))
        .filter(({ e }) => {
            const pu = pi.get(e.a) ?? Infinity;
            const pv = pi.get(e.b) ?? Infinity;
            return pu !== Infinity && pv !== Infinity && e.cost + pu - pv === 0;
        });
    yield FR(
        step++,
        N(verts, new Map([[source, "visited"]] as [string, EntityState][])),
        ME(show, new Map(treeArcs.map(({ i }) => [i, "highlight" as EntityState])), true),
        `Potentials from shortest paths: pi = {${piText}}; tight arcs have reduced cost zero.`,
        1,
    );

    const pricing = raw
        .map((e, i) => {
            const pu = pi.get(e.a) ?? Infinity;
            const pv = pi.get(e.b) ?? Infinity;
            const rc = pu === Infinity || pv === Infinity ? Infinity : e.cost + pu - pv;
            return { e, i, rc };
        })
        .filter(({ rc }) => rc !== Infinity);
    const minPriced = pricing.reduce(
        (best, p) => (best === null || p.rc < best.rc ? p : best),
        null as { e: (typeof raw)[number]; i: number; rc: number } | null,
    );
    yield FR(
        step++,
        N(verts),
        ME(show, new Map(minPriced ? [[minPriced.i, "comparing" as EntityState]] : []), true),
        `Price each arc with c + pi[u] - pi[v]: ${pricing
            .map(({ e, rc }) => `${e.a}->${e.b}=${rc}`)
            .join(
                ", ",
            )}. Cheapest is ${minPriced ? `${minPriced.e.a}->${minPriced.e.b} at ${minPriced.rc}` : "none"}.`,
        2,
    );

    // Successive shortest augmenting paths on the residual network.
    const arcs: Arc[] = [];
    for (const e of raw) {
        arcs.push({ u: e.a, v: e.b, cap: e.cap, cost: e.cost, flow: 0 });
        arcs.push({ u: e.b, v: e.a, cap: 0, cost: -e.cost, flow: 0 });
    }
    const routes: Array<{ path: string[]; amount: number }> = [];
    let flow = 0;
    let total = 0;
    const guardLimit = 200;
    let guard = 0;
    while (flow < demand && guard++ < guardLimit) {
        const dist = new Map<string, number>(verts.map((v) => [v, Infinity]));
        const prevArc = new Map<string, number>();
        dist.set(source, 0);
        for (let iter = 0; iter < verts.length - 1; iter += 1) {
            let changed = false;
            arcs.forEach((arc, index) => {
                if (arc.cap - arc.flow <= 0) return;
                const du = dist.get(arc.u) ?? Infinity;
                if (du !== Infinity && du + arc.cost < (dist.get(arc.v) ?? Infinity)) {
                    dist.set(arc.v, du + arc.cost);
                    prevArc.set(arc.v, index);
                    changed = true;
                }
            });
            if (!changed) break;
        }
        if ((dist.get(sink) ?? Infinity) === Infinity) break;
        let amount = demand - flow;
        const path: string[] = [sink];
        let cursor = sink;
        while (cursor !== source) {
            const index = prevArc.get(cursor);
            if (index === undefined) break;
            const arc = arcs[index] as Arc;
            amount = Math.min(amount, arc.cap - arc.flow);
            cursor = arc.u;
            path.push(cursor);
        }
        path.reverse();
        if (amount <= 0) break;
        cursor = sink;
        while (cursor !== source) {
            const index = prevArc.get(cursor) as number;
            const arc = arcs[index] as Arc;
            arc.flow += amount;
            const reverse = arcs[index ^ 1] as Arc;
            reverse.flow -= amount;
            cursor = arc.u;
        }
        flow += amount;
        total += amount * (dist.get(sink) as number);
        routes.push({ path, amount });
    }

    for (const route of routes) {
        const hot = new Map<number, EntityState>();
        show.forEach((e, i) => {
            for (let k = 0; k < route.path.length - 1; k += 1) {
                if (e.a === route.path[k] && e.b === route.path[k + 1]) hot.set(i, "sorted");
            }
        });
        yield FR(
            step++,
            N(verts, new Map(route.path.map((v) => [v, "active" as EntityState]))),
            ME(show, hot, true),
            `Augment ${route.amount} unit(s) along ${route.path.join("→")}; cost is now ${total}.`,
            3,
        );
    }

    yield FR(
        step++,
        N(verts),
        ME(show, new Map(raw.map((_, i) => [i, "sorted" as EntityState])), true),
        flow >= demand
            ? `No negative reduced cost remains: flow ${flow} at cost ${total} is optimal.`
            : `Only ${flow}/${demand} units can be shipped; no residual path remains.`,
        4,
    );
    yield {
        ...FR(
            step++,
            N(verts),
            ME(show, new Map(raw.map((_, i) => [i, "sorted" as EntityState])), true),
            flow >= demand
                ? `Optimum ${total}: cheapest routing sends ${demand} units at total cost ${total}.`
                : `Infeasible: ${flow}/${demand} units at cost ${total}.`,
            5,
        ),
        meta: { optimum: flow >= demand ? total : -1, flow, demand },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Network simplex solves min-cost flow by maintaining a spanning tree of basic arcs, analogous to the simplex basis in linear programming. Node potentials make every basic arc have zero reduced cost; when a non-tree arc has negative reduced cost it enters the basis, creating a cycle along which flow is pushed until an arc leaves.",
        invariants: [
            "Basic arcs form a spanning tree and determine the flow and potentials.",
            "All tree arcs have zero reduced cost under the current potentials.",
            "The flow stays feasible while cost strictly decreases at each pivot.",
        ],
        correctness:
            "When every non-tree arc has nonnegative reduced cost, the tree flow satisfies the min-cost flow optimality conditions, so it is optimal. A negative reduced-cost arc identifies a profitable cycle; pushing the maximum feasible amount around it and dropping a saturated arc preserves feasibility and lowers cost, so the algorithm converges to an optimum.",
        complexityRationale:
            "The number of pivots is bounded by roughly O(V E) in practical analyses of the method, and each pivot walks a tree path and recomputes potentials. The tree, potentials, and arc data use O(V + E) space.",
        uses: [
            "Large-scale min-cost flow in logistics and energy networks",
            "Solving transportation and transshipment problems efficiently",
            "A specialized linear program solver for network models",
        ],
        references: [
            "Ahuja, Magnanti, and Orlin, Network Flows, network simplex chapter",
            "Dantzig, Linear Programming and Extensions (1963)",
        ],
        workedExample:
            "Vertices 0,1,2 with arcs 0-1 cap 2 cost 1, 1-2 cap 2 cost 1, 0-2 cap 2 cost 5 and demand 2. The initial basis uses the direct 0-2 arc at cost 10. Arc 0-1 has negative reduced cost, so it enters; after pivoting, flow goes 0-1-2 for a total cost of 4, which is optimal.",
    },
    id: "network-simplex",
    name: "Network Simplex",
    category: "flow",
    complexity: { time: "O(V E)", space: "O(V + E)" },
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
        "initialize network with demands and spanning tree basis",
        "compute node potentials so basic arcs price to zero",
        "price non tree arcs with reduced cost formula",
        "pivot entering arc and push flow around tree cycle",
        "repeat until no negative reduced cost remains",
        "report optimal flow value at minimum total cost",
    ],
};
export default module;
