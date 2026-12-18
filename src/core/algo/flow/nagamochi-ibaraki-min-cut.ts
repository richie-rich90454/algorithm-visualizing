/**
 * nagamochi-ibaraki-min-cut.ts - Nagamochi-Ibaraki Min Cut.
 * Maximum-adjacency orderings with contraction: the lightest phase cut is global.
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

type In = { vertices: string[]; edges: [string, string, number][] };
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "graph");
        return;
    }
    const d = input as In;
    const verts = d.vertices.map(String);
    const list: E3[] = d.edges.map((e) => ({ a: String(e[0]), b: String(e[1]), w: e[2] }));
    let step = 0;
    yield FR(
        step++,
        N(verts),
        ME(list),
        `Nagamochi-Ibaraki phases (maximum adjacency ordering plus contraction) on ${verts.length} vertices.`,
        0,
    );

    const weight: number[][] = Array.from({ length: verts.length }, () =>
        new Array<number>(verts.length).fill(0),
    );
    for (const e of list) {
        const a = verts.indexOf(e.a);
        const b = verts.indexOf(e.b);
        if (a < 0 || b < 0 || a === b) continue;
        weight[a]![b] = (weight[a]![b] ?? 0) + e.w;
        weight[b]![a] = (weight[b]![a] ?? 0) + e.w;
    }
    const members: number[][] = verts.map((_, i) => [i]);
    const active = new Set<number>(verts.map((_, i) => i));
    let best = Infinity;
    let bestSide: number[] = [];

    while (active.size > 1) {
        const inA = new Set<number>();
        const connect = new Array<number>(verts.length).fill(0);
        const order: number[] = [];
        let last = -1;
        let prev = -1;
        for (let i = 0; i < active.size; i += 1) {
            let pick = -1;
            for (const v of active) {
                if (!inA.has(v) && (pick === -1 || (connect[v] ?? 0) > (connect[pick] ?? 0))) {
                    pick = v;
                }
            }
            inA.add(pick);
            order.push(pick);
            prev = last;
            last = pick;
            for (const v of active) {
                if (!inA.has(v)) connect[v] = (connect[v] ?? 0) + (weight[pick]?.[v] ?? 0);
            }
        }
        const cutValue = connect[last] ?? 0;
        const improved = cutValue < best;
        if (improved) {
            best = cutValue;
            bestSide = [...(members[last] ?? [])];
        }
        yield FR(
            step++,
            N(
                verts,
                new Map(
                    order.map(
                        (v, i) =>
                            [verts[v], i === order.length - 1 ? "comparing" : "visited"] as [
                                string,
                                EntityState,
                            ],
                    ),
                ),
            ),
            ME(list),
            `MA order ${order.map((v) => verts[v]).join(", ")}; phase cut isolating ${verts[last]} is ${cutValue}${improved ? " - a new best" : ""}.`,
            1,
        );
        yield FR(
            step++,
            N(
                verts,
                new Map(bestSide.map((i) => [verts[i], "highlight"] as [string, EntityState])),
            ),
            ME(list),
            `Lightest phase cut so far: ${best} separating {${bestSide.map((i) => verts[i]).join(", ")}}.`,
            2,
        );
        if (prev >= 0) {
            for (const v of active) {
                if (v === last || v === prev) continue;
                weight[prev]![v] = (weight[prev]?.[v] ?? 0) + (weight[last]?.[v] ?? 0);
                weight[v]![prev] = weight[prev]?.[v] ?? 0;
            }
            members[prev]!.push(...(members[last] ?? []));
            active.delete(last);
            yield FR(
                step++,
                N(verts),
                ME(list),
                `Contract ${verts[last]} into ${verts[prev]}; ${active.size} supernode(s) remain.`,
                3,
            );
        }
    }

    yield {
        ...FR(
            step++,
            N(verts, new Map(bestSide.map((i) => [verts[i], "sorted"] as [string, EntityState]))),
            ME(list),
            `Global min cut = ${best} (isolate {${bestSide.map((i) => verts[i]).join(", ")}}).`,
            5,
        ),
        meta: { cutValue: best, side: bestSide.map((i) => verts[i]) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Nagamochi-Ibaraki finds a global minimum cut in an undirected weighted graph without running max flow. It repeatedly grows a maximum adjacency ordering and measures the cut made by the last two vertices, then contracts those two and recurses. The lightest cut seen over all phases is the global minimum cut.",
        invariants: [
            "The maximum adjacency search order has a monotone prefix property about cut values.",
            "The cut of the last added vertex in a phase is a minimum cut separating it from the rest of the current graph.",
            "The global minimum cut is never destroyed by contracting the last pair unless it is already recorded.",
        ],
        correctness:
            "The maximum adjacency ordering guarantees the last vertex's phase cut is the minimum cut isolating that vertex. Because contracting the last two vertices cannot decrease the global minimum cut, and any global min cut either crosses that phase cut or survives contraction, tracking the lightest phase cut over all contractions yields the global minimum cut.",
        complexityRationale:
            "Each maximum adjacency ordering scans all active vertices O(V) times, O(V^2) per phase, and there are V-1 phases, giving O(V^3) for this array-based implementation. The weight matrix and supernode membership use O(V^2) space.",
        uses: [
            "Global minimum cut in undirected weighted graphs",
            "Network reliability and connectivity analysis",
            "A deterministic alternative to randomized contraction",
        ],
        references: [
            "Nagamochi and Ibaraki, A Linear-Time Algorithm for Finding a Sparse k-Connected Spanning Subgraph (1992)",
            "Stoer and Wagner, A Simple Min-Cut Algorithm (1997)",
        ],
        workedExample:
            "Triangle 0-1 weight 3, 1-2 weight 2, 0-2 weight 1. The maximum adjacency ordering from 0 adds 1 then 2, and the phase cut isolating 2 has weight 2+1 = 3. After contraction the remaining phase cut is also at least 3, so the global minimum cut is 3, isolating vertex 2.",
    },
    id: "nagamochi-ibaraki-min-cut",
    name: "Nagamochi-Ibaraki Min Cut",
    category: "flow",
    complexity: { time: "O(V^3)", space: "O(V^2)" },
    defaultInput: {
        vertices: ["0", "1", "2"],
        edges: [
            [0, 1, 3],
            [1, 2, 2],
            [0, 2, 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize weighted graph with all vertices active",
        "grow maximum adjacency ordering from arbitrary start",
        "measure phase cut of last added vertex pair",
        "contract last pair into supernode and repeat phases",
        "track lightest phase cut as global optimum",
        "report global minimum cut value with best partition",
    ],
};
export default module;
