/**
 * project-selection-problem.ts - Project Selection Problem.
 * Pick profitable projects with prerequisites: max closure in disguise.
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
): { value: number; paths: string[][]; reachable: Set<string> } => {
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
    const reachable = new Set<string>([s]);
    const stack: string[] = [s];
    while (stack.length > 0) {
        const u = stack.pop() as string;
        for (const v of adj.get(u) ?? [])
            if (!reachable.has(v) && (cap.get(u + ">" + v) ?? 0) > 0) {
                reachable.add(v);
                stack.push(v);
            }
    }
    return { value, paths, reachable };
};

type In = { vertices: string[]; weights: number[]; arcs: [string, string][] };
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "digraph");
        return;
    }
    const d = input as In;
    const verts = [...d.vertices];
    const w = new Map<string, number>(verts.map((v, i) => [v, d.weights[i] as number]));
    let step = 0;
    const show: E3[] = d.arcs.map((a) => ({ a: a[0], b: a[1], w: 1 }));
    yield FR(
        step++,
        N(verts),
        ME(show, new Map(), true),
        `Projects ${verts.map((v) => `${v}(${(w.get(v) ?? 0) >= 0 ? "+" : ""}${w.get(v)})`).join(", ")} with prerequisite arcs ${d.arcs.map((a) => `${a[0]}->${a[1]}`).join(", ") || "none"}.`,
        0,
    );
    const S = "S";
    const T = "T";
    const all = [...verts, S, T];
    const fe: FE[] = [];
    let pos = 0;
    for (const v of verts) {
        const wv = w.get(v) as number;
        if (wv > 0) {
            fe.push({ a: S, b: v, cap: wv });
            pos += wv;
        } else fe.push({ a: v, b: T, cap: -wv });
    }
    const INF = pos + 1;
    for (const a of d.arcs) fe.push({ a: a[0], b: a[1], cap: INF });
    yield FR(
        step++,
        N(all),
        ME(
            fe.map((e) => ({ a: e.a, b: e.b, w: e.cap })),
            new Map(),
            true,
        ),
        `Reduction built: positive profit ${pos}, infinite arcs enforce prerequisites.`,
        1,
    );
    const f = maxflow(all, fe, S, T);
    const selected = verts.filter((v) => f.reachable.has(v));
    const profit = pos - f.value;
    yield FR(
        step++,
        N(all),
        ME(
            fe.map((e) => ({ a: e.a, b: e.b, w: e.cap })),
            new Map(),
            true,
        ),
        `Min cut ${f.value}: best net profit ${pos} - ${f.value} = ${profit}.`,
        2,
    );
    yield FR(
        step++,
        N(
            verts,
            new Map(selected.map((v) => [v, "visited" as EntityState])) as [string, EntityState][],
        ),
        ME(show, new Map(), true),
        `Source side of the min cut is {${f.reachable.has(S) ? [...f.reachable].filter((v) => v !== S && v !== T).join(", ") : ""}}: these projects form the optimal closure.`,
        3,
    );
    yield {
        ...FR(
            step++,
            N(
                verts,
                new Map(selected.map((v) => [v, "visited" as EntityState])) as [
                    string,
                    EntityState,
                ][],
            ),
            ME(show, new Map(), true),
            `Optimal selection {${selected.join(", ")}} with net profit ${profit}.`,
            4,
        ),
        meta: { profit, selected },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Project selection chooses a subset of projects with profits and costs, subject to prerequisites: taking a project forces taking the ones it depends on. It maps directly to maximum-weight closure, and therefore to a minimum cut where infinite arcs encode each prerequisite.",
        invariants: [
            "An infinite arc from a project to its prerequisite forbids taking one without the other.",
            "Positive weights go to the source side and negative costs to the sink side of the cut.",
            "Net profit equals the sum of positive weights minus the cut capacity.",
        ],
        correctness:
            "Any feasible project set is a closed set in the dependency graph, and any closed set respects all prerequisites. The min-cut reduction makes maximizing closure weight equivalent to minimizing cut capacity, so the minimum cut identifies the feasible set with the greatest net profit.",
        complexityRationale:
            "The network has one vertex per project plus source and sink and E prerequisite arcs, and one max flow costs about O(V E^2). The dependency graph and flow network use O(V + E) space.",
        uses: [
            "Capital budgeting with prerequisite constraints",
            "Selecting research or engineering portfolios",
            "Feature selection with dependency rules",
        ],
        references: [
            "Picard, Maximal Closure of a Graph and Applications to Combinatorial Problems (1976)",
            "Ahuja, Magnanti, and Orlin, Network Flows, project selection",
        ],
        workedExample:
            "Projects P1 profit 5, P2 profit 4, and cost C of 6, with arcs P2 to P1 and P1 to C. Choosing P2 forces P1 which forces C, giving 5+4-6 = 3. The empty set scores 0 and {P1,C} scores -1, so {P1,P2,C} with net profit 3 is optimal.",
    },
    id: "project-selection-problem",
    name: "Project Selection Problem",
    category: "flow",
    complexity: { time: "O(V E^2)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["P1", "P2", "C"],
        weights: [5, 4, -6],
        arcs: [
            ["P2", "P1"],
            ["P1", "C"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize projects with profits and prerequisite arcs",
        "build source sink network with infinite dependency arcs",
        "run max flow to find minimum selection cut",
        "derive net profit as positive sum minus cut value",
        "enumerate feasible sets to confirm the choice and report the optimal project set",
    ],
};
export default module;
