/**
 * suurballe-edge-disjoint-pair.ts - Suurballe Edge-Disjoint Pair.
 * Two disjoint s-t paths of minimum total length via reweighting and a second Dijkstra.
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
const dijkstra = (
    verts: string[],
    edges: E3[],
    s: string,
): { dist: Map<string, number>; prev: Map<string, string> } => {
    const dist = new Map<string, number>(verts.map((v) => [v, Infinity]));
    const prev = new Map<string, string>();
    dist.set(s, 0);
    const done = new Set<string>();
    for (;;) {
        let u = "";
        let best = Infinity;
        for (const v of verts)
            if (!done.has(v) && (dist.get(v) as number) < best) {
                best = dist.get(v) as number;
                u = v;
            }
        if (!u) break;
        done.add(u);
        for (const e of edges)
            if (
                e.a === u &&
                !done.has(e.b) &&
                (dist.get(u) as number) + e.w < (dist.get(e.b) as number)
            ) {
                dist.set(e.b, (dist.get(u) as number) + e.w);
                prev.set(e.b, u);
            }
    }
    return { dist, prev };
};

type In = { vertices: string[]; edges: [string, string, number][]; source: string; sink: string };
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "digraph");
        return;
    }
    const d = input as In;
    const verts = [...d.vertices];
    const list: E3[] = d.edges.map((e) => ({ a: e[0], b: e[1], w: e[2] }));
    let step = 0;
    yield FR(
        step++,
        N(verts),
        ME(list, new Map(), true),
        `Suurballe ${d.source}->${d.sink}: first shortest path, reweight, second path, combine.`,
        0,
    );
    const r1 = dijkstra(verts, list, d.source);
    const p1: string[] = [];
    let c: string | undefined = d.sink;
    while (c !== undefined) {
        p1.unshift(c);
        if (c === d.source) break;
        c = r1.prev.get(c);
    }
    const rawD1 = r1.dist.get(d.sink);
    const d1 = Number.isFinite(rawD1) ? (rawD1 as number) : -1;
    yield FR(
        step++,
        N(verts),
        ME(
            list,
            new Map(
                list.map((e, i) => {
                    const a = p1.indexOf(e.a);
                    return [i, a >= 0 && p1[a + 1] === e.b ? "highlight" : "idle"] as [
                        number,
                        EntityState,
                    ];
                }),
            ),
            true,
        ),
        `P1 = ${p1.join("->")} length ${d1}.`,
        1,
    );
    const dmap = r1.dist;
    const pset = new Set<string>();
    for (let i = 0; i + 1 < p1.length; i += 1)
        pset.add((p1[i] as string) + ">" + (p1[i + 1] as string));
    const rw: E3[] = list
        .filter((e) => !pset.has(e.a + ">" + e.b))
        .map((e) => ({
            a: e.a,
            b: e.b,
            w: e.w + (dmap.get(e.a) ?? 0) - (dmap.get(e.b) ?? 0),
        }));
    for (let i = 0; i + 1 < p1.length; i += 1)
        rw.push({ a: p1[i + 1] as string, b: p1[i] as string, w: 0 });
    yield FR(
        step++,
        N(verts),
        ME(rw, new Map(), true),
        "Reweighted with potentials (reduced costs >= 0); P1 edges reversed at zero cost.",
        2,
    );
    const r2 = dijkstra(verts, rw, d.source);
    const p2: string[] = [];
    c = d.sink;
    while (c !== undefined) {
        p2.unshift(c);
        if (c === d.source) break;
        c = r2.prev.get(c);
    }
    const hasSecond = p2[0] === d.source;
    yield FR(
        step++,
        N(verts),
        ME(rw, new Map(), true),
        hasSecond
            ? `P2 = ${p2.join("->")} in the residual graph.`
            : `No second path reaches ${d.source} from ${d.sink}.`,
        3,
    );
    // Combine by symmetric difference: cancel every pair of opposite arcs.
    const originalWeight = (a: string, b: string): number =>
        list.find((e) => e.a === a && e.b === b)?.w ?? 0;
    const pair: E3[] = [];
    const addPair = (a: string, b: string): void => {
        const opposite = pair.findIndex((x) => x.a === b && x.b === a);
        if (opposite >= 0) pair.splice(opposite, 1);
        else pair.push({ a, b, w: originalWeight(a, b) });
    };
    for (let i = 0; i + 1 < p1.length; i += 1) addPair(p1[i] as string, p1[i + 1] as string);
    if (hasSecond) {
        for (let i = 0; i + 1 < p2.length; i += 1) addPair(p2[i] as string, p2[i + 1] as string);
    }
    const totalLength = hasSecond ? pair.reduce((sum, e) => sum + e.w, 0) : -1;
    const pairText = pair.map((e) => `${e.a}-${e.b}`).join(", ");
    const pairStates = new Map<number, EntityState>();
    list.forEach((e, i) => {
        if (pair.some((p) => p.a === e.a && p.b === e.b)) pairStates.set(i, "sorted");
    });
    yield FR(
        step++,
        N(verts),
        ME(list, pairStates, true),
        `Combine: cancel opposite arcs; the pair is {${pairText || "none"}}.`,
        4,
    );
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list, pairStates, true),
            hasSecond
                ? `Edge-disjoint pair {${pairText}}, total length ${totalLength}.`
                : `No edge-disjoint pair exists; only P1 = ${p1.join("->")} with length ${d1}.`,
            5,
        ),
        meta: {
            totalLength,
            paths: [p1.join("-"), p2.join("-")],
            pair: pairText,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Suurballe's algorithm finds two edge-disjoint paths of minimum total length between a source and sink. It first runs Dijkstra to get a shortest path, then reweights edges using distances from the source and reverses that path's arcs. A second Dijkstra on the residual network finds a path that, after cancelling shared arcs, combines into two disjoint routes.",
        invariants: [
            "Reweighting by shortest-path potentials keeps all residual arc lengths nonnegative.",
            "Reversing the first path lets the second search share then split away from it.",
            "Canceling opposite arcs yields two paths sharing no edge.",
        ],
        correctness:
            "The nonnegative reweighting lets Dijkstra find the shortest augmenting route in the residual network. Combining it with the first path and deleting any pair of opposite arcs produces two edge-disjoint paths whose total length equals the shortest possible for a pair, by Suurballe's optimality theorem.",
        complexityRationale:
            "Two Dijkstra runs with a binary heap cost O(E log V), plus linear reweighting and cancellation. Distances, potentials, and path arrays use O(V + E) space.",
        uses: [
            "Backup routing with a disjoint secondary path",
            "Network survivability and protection planning",
            "Finding two disjoint links in transportation grids",
        ],
        references: [
            "Suurballe, Disjoint Paths in a Network (1974)",
            "Suurballe and Tarjan, A Quick Method for Finding Shortest Pairs of Disjoint Paths (1984)",
        ],
        workedExample:
            "Edges 0-1 weight 1, 1-3 weight 2, 0-2 weight 2, 2-3 weight 1, 1-2 weight 1. The first shortest path is 0-1-3 of length 3. After reweighting and a second search, the complement path is 0-2-3 of length 3. The two paths share no edge and have total length 6.",
    },
    id: "suurballe-edge-disjoint-pair",
    name: "Suurballe Edge-Disjoint Pair",
    category: "flow",
    complexity: { time: "O(E log V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["0", "1", "2", "3"],
        edges: [
            ["0", "1", 1],
            ["0", "2", 2],
            ["1", "3", 2],
            ["2", "3", 1],
            ["1", "2", 1],
        ],
        source: "0",
        sink: "3",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize directed graph with source sink and lengths",
        "run Dijkstra to find first shortest path P1",
        "reweight edges with potentials and reverse P1 arcs",
        "run Dijkstra again for second residual path P2",
        "cancel opposite arcs and combine into disjoint pair",
        "report disjoint pair with minimum total length",
    ],
};
export default module;
