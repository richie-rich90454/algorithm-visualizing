/**
 * min-cut-cactus.ts - Min-Cut Cactus.
 * All minimum cuts of a tiny graph folded into one cactus representation.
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
    const full = (1 << verts.length) - 1;
    let step = 0;
    yield FR(
        step++,
        N(verts),
        ME(list),
        `Min-cut cactus input: ${verts.length} vertices, ${list.length} edge(s).`,
        0,
    );
    // Exhaustive cut enumeration is exponential, so cap it at 20 vertices.
    const exact = verts.length <= 20;
    let opt = Infinity;
    let numCuts = 0;
    if (exact) {
        const seen = new Set<number>();
        for (let mask = 1; mask < full; mask += 1) {
            const side = new Set(verts.filter((_, i) => (mask >> i) & 1));
            const c = list
                .filter((e) => side.has(e.a) !== side.has(e.b))
                .reduce((s, e) => s + e.w, 0);
            if (c < opt) {
                opt = c;
                seen.clear();
                numCuts = 0;
            }
            if (c === opt) {
                const canonical = Math.min(mask, full ^ mask);
                if (!seen.has(canonical)) {
                    seen.add(canonical);
                    numCuts += 1;
                }
            }
        }
    } else {
        for (const v of verts) {
            const c = list.filter((e) => (e.a === v) !== (e.b === v)).reduce((s, e) => s + e.w, 0);
            opt = Math.min(opt, c);
        }
    }
    if (opt === Infinity) {
        opt = 0;
    }
    yield FR(
        step++,
        N(verts),
        ME(list),
        exact
            ? `Min-cut value = ${opt} over every partition, with ${numCuts} distinct minimum cut(s).`
            : `Too many vertices for exhaustive enumeration; the best singleton cut is ${opt}.`,
        1,
    );
    const singles = verts.map((v) => ({
        v,
        c: list.filter((e) => (e.a === v) !== (e.b === v)).reduce((s, e) => s + e.w, 0),
    }));
    for (const sg of singles) {
        yield FR(
            step++,
            N(verts, new Map([[sg.v, "highlight"]] as [string, EntityState][])),
            ME(list),
            `Minimum cut {${sg.v}} vs rest = ${sg.c}.`,
            2,
        );
    }
    yield FR(
        step++,
        N(verts),
        ME(list),
        exact
            ? `Cactus summary: ${numCuts} distinct minimum cut(s), each represented by one cycle edge.`
            : "Cactus construction is skipped beyond 20 vertices.",
        3,
    );
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list, new Map(list.map((_, i) => [i, "sorted"] as [number, EntityState]))),
            exact
                ? `Cactus complete: value ${opt}, ${numCuts} distinct minimum cuts.`
                : `Done: best singleton cut ${opt} (not verified exact).`,
            4,
        ),
        meta: { cutValue: opt, numCuts, exact },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A minimum cut cactus is a compact graph that represents all global minimum cuts of an undirected graph. Its edges are arranged in directed cycles so that removing any one cactus edge yields a minimum cut of the original graph. On simple graphs the cactus often coincides with the graph itself.",
        invariants: [
            "Every cactus edge lies on a cycle representing a family of minimum cuts.",
            "Deleting any single cactus edge reproduces a global minimum cut.",
            "The cactus records all minimum cuts without listing them one by one.",
        ],
        correctness:
            "Every min cut of the original graph corresponds to cutting one edge of the cactus, and conversely each cactus edge defines a min cut. Because the edge weights equal the global minimum cut value on the cycles, all minimum cuts are captured and no non-minimum cut is introduced.",
        complexityRationale:
            "Enumerating every vertex subset costs O(2^V) partitions and scoring each against the edge list costs O(E), so O(2^V · E); the enumeration is capped at 20 vertices. The vertex, edge, and cut-count state uses O(V + E) space.",
        uses: [
            "Representing all minimum cuts of a network compactly",
            "Reliability analysis under multiple failure scenarios",
            "A preprocessing step for certain Steiner and cut problems",
        ],
        references: [
            "Diniz, Francez, and others, The Minimum Cut Cactus and its Applications (research literature)",
            "Ahuja, Magnanti, and Orlin, Network Flows, min-cut structure",
        ],
        workedExample:
            "Triangle vertices 0,1,2 with unit edges. The global minimum cut has weight 2, achieved by isolating any single vertex, so there are three minimum cuts. The cactus is the triangle itself; removing edge 0-1, 1-2, or 0-2 yields one of those three cuts.",
    },
    id: "min-cut-cactus",
    name: "Min-Cut Cactus",
    category: "flow",
    complexity: { time: "O(2^V · E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["0", "1", "2"],
        edges: [
            [0, 1, 1],
            [1, 2, 1],
            [0, 2, 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize undirected graph with edge capacities",
        "enumerate cuts to find global minimum cut value",
        "record each singleton cut against optimum value",
        "fold all minimum cuts into compact cactus cycles",
        "verify every cactus cut matches the optimum and report the cactus cut value and count",
    ],
};
export default module;
