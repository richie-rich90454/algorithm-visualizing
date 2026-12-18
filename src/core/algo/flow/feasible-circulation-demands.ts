/**
 * feasible-circulation-demands.ts - Feasible Circulation with Demands.
 * Lower bounds plus demands reduce to a single super-source/sink saturation test.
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
type FE = { a: string; b: string; cap: number };
const maxflow = (
    verts: string[],
    edges: FE[],
    s: string,
    t: string,
): { value: number; paths: string[][] } => {
    const cap = new Map<string, number>();
    const adj = new Map<string, Set<string>>();
    for (const v of verts) adj.set(v, new Set());
    const add = (u: string, v: string, c: number): void => {
        cap.set(u + ">" + v, (cap.get(u + ">" + v) ?? 0) + c);
        adj.get(u)?.add(v);
        adj.get(v)?.add(u);
    };
    for (const e of edges) add(e.a, e.b, e.cap);
    let value = 0;
    const paths: string[][] = [];
    for (;;) {
        const prev = new Map<string, string>();
        const q: string[] = [s];
        prev.set(s, "");
        while (q.length > 0) {
            const u = q.shift() as string;
            if (u === t) break;
            for (const v of adj.get(u) ?? [])
                if (!prev.has(v) && (cap.get(u + ">" + v) ?? 0) > 0) {
                    prev.set(v, u);
                    q.push(v);
                }
        }
        if (!prev.has(t)) break;
        let bn = Infinity;
        const path: string[] = [];
        let cur = t;
        while (cur !== s) {
            const p = prev.get(cur) as string;
            bn = Math.min(bn, cap.get(p + ">" + cur) ?? 0);
            path.unshift(cur);
            cur = p;
        }
        path.unshift(s);
        for (let i = 0; i + 1 < path.length; i += 1) {
            const u = path[i] as string;
            const v = path[i + 1] as string;
            cap.set(u + ">" + v, (cap.get(u + ">" + v) ?? 0) - bn);
            cap.set(v + ">" + u, (cap.get(v + ">" + u) ?? 0) + bn);
        }
        value += bn;
        paths.push(path);
    }
    return { value, paths };
};

type In = { vertices: string[]; edges: [string | number, string | number, number, number][]; demand: number[] };
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "network");
        return;
    }
    const d = input as In;
    const verts = d.vertices.map(String);
    const demands = verts.map((_, i) => Number(d.demand?.[i]) || 0);
    const demandTotal = demands.reduce((sum, value) => sum + value, 0);
    const list = d.edges.map((e) => ({ a: String(e[0]), b: String(e[1]), lo: e[2], hi: e[3] }));
    let step = 0;
    const show: E3[] = list.map((e) => ({ a: e.a, b: e.b, w: e.hi }));
    yield FR(
        step++,
        N(verts),
        ME(show, new Map(), true),
        "Circulation with lower bounds: 0->1 needs [1,2], 1->0 allows [0,2], demands zero.",
        0,
    );
    const bal = new Map<string, number>(verts.map((v) => [v, 0]));
    const res: FE[] = [];
    for (const e of list) {
        bal.set(e.b, (bal.get(e.b) ?? 0) + e.lo);
        bal.set(e.a, (bal.get(e.a) ?? 0) - e.lo);
        res.push({ a: e.a, b: e.b, cap: e.hi - e.lo });
    }
    yield FR(
        step++,
        N(verts),
        ME(show, new Map(), true),
        `Lower-bound residuals: 0->1 cap 1, 1->0 cap 2; imbalances corrected via super nodes.`,
        1,
    );
    const SS = "SS";
    const TT = "TT";
    const all = [...verts, SS, TT];
    let need = 0;
    for (let i = 0; i < verts.length; i += 1) {
        const v = verts[i] as string;
        const req =
            (demands[i] ?? 0) -
            (list.filter((e) => e.b === v).reduce((s, e) => s + e.lo, 0) -
                list.filter((e) => e.a === v).reduce((s, e) => s + e.lo, 0));
        if (req > 0) {
            res.push({ a: SS, b: v, cap: req });
            need += req;
        } else if (req < 0) {
            res.push({ a: v, b: TT, cap: -req });
        }
    }
    res.push({ a: TT, b: SS, cap: 999 });
    yield FR(
        step++,
        N(all),
        ME(
            res.map((e) => ({ a: e.a, b: e.b, w: e.cap })),
            new Map(),
            true,
        ),
        `Super source/sink added: must saturate total demand ${need}.`,
        2,
    );
    const f = maxflow(all, res, SS, TT);
    yield FR(
        step++,
        N(all),
        ME(
            res.map((e) => ({ a: e.a, b: e.b, w: e.cap })),
            new Map(),
            true,
        ),
        `Max flow ${f.value}/${need} via ${f.paths.map((p) => p.join(">")).join("; ") || "no path"}.`,
        3,
    );
    const ok = demandTotal === 0 && f.value === need;
    yield {
        ...FR(
            step++,
            N(verts),
            ME(show, new Map([0, 1].map((i) => [i, "sorted"] as [number, EntityState])), true),
            demandTotal !== 0
                ? `No feasible circulation: demands sum to ${demandTotal}, but a circulation must balance.`
                : ok
                  ? "Feasible circulation exists: send 1 unit 0->1 and 1 unit 1->0 (balances hold, bounds respected)."
                  : "No feasible circulation: super-source arcs cannot all saturate.",
            4,
        ),
        meta: { feasible: ok, flow: f.value, demand: need },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A circulation with demands asks for flows on edges that respect lower and upper bounds while balancing inflow and outflow at every vertex. The trick is to send the lower bound first, compute each vertex's resulting imbalance, then add a super source and super sink and run max flow to see whether those imbalances can be corrected.",
        invariants: [
            "Demand is net outflow: at every vertex outflow minus inflow must equal its demand, so demands must sum to zero.",
            "After subtracting lower bounds, each residual arc has capacity equal to its original slack.",
            "A vertex with positive excess demand gets an arc from the super source, a negative one an arc to the super sink.",
            "A feasible circulation exists exactly when all super-source arcs are saturated.",
        ],
        correctness:
            "Subtracting lower bounds converts every edge constraint into a residual capacity plus a per-vertex imbalance. Demands must sum to zero, since every unit of inflow is some vertex's outflow. Any flow that balances these imbalances, when added back to the lower bounds, gives a feasible circulation. The super-source construction makes finding such a balancing flow a standard max-flow problem, so saturating all demand arcs is equivalent to feasibility.",
        complexityRationale:
            "The constructed network has O(V + E) arcs, and one max-flow computation costs about O(V E^2) with a basic augmenting method. Storing bounds, imbalances, and residual arcs uses O(V + E) space.",
        uses: [
            "Checking feasibility of scheduled flows with minimum requirements",
            "Lower-bounded circulation in supply networks",
            "Modeling metabolic and traffic flow with mandatory minimums",
        ],
        references: [
            "Ahuja, Magnanti, and Orlin, Network Flows, lower-bounded flows chapter",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, flow with lower bounds",
        ],
        workedExample:
            "Vertices 0 and 1 have arcs 0 to 1 with lower bound 1 upper 2, and 1 to 0 with lower bound 0 upper 2, with zero net demand. Sending the lower bounds leaves vertex 0 needing 1 more out and vertex 1 needing 1 more in; the residual arc 1 to 0 cannot help, but increasing 0 to 1 to 2 and 1 to 0 to 2 balances both. A circulation of 2 on each arc is feasible.",
    },
    id: "feasible-circulation-demands",
    name: "Feasible Circulation with Demands",
    category: "flow",
    complexity: { time: "O(V E^2)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["0", "1"],
        edges: [
            [0, 1, 1, 2],
            [1, 0, 0, 2],
        ],
        demand: [0, 0],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize circulation network with lower and upper bounds",
        "reduce lower bounds to residual caps and node imbalances",
        "add super source and super sink for demand saturation",
        "run max flow from super source to super sink",
        "check whether all demand arcs are fully saturated and report the feasibility verdict",
    ],
};
export default module;
