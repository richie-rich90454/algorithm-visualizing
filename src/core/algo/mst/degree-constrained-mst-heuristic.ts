/**
 * degree-constrained-mst-heuristic.ts – Degree-Constrained MST Heuristic.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A degree-constrained spanning tree limits how many tree edges may touch
 * each vertex. This heuristic runs Kruskal's greedy scan but skips any edge
 * that would exceed the per-vertex degree bound or form a cycle. It is fast
 * and often optimal on small graphs, though the exact problem is NP-hard.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) – dominated by sorting the edges
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under test is YELLOW (comparing).
 *   - An accepted edge turns GREEN (sorted).
 *   - A skipped edge flashes RED (swapped).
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
    description: `Empty input — no ${what} to process.`,
    codeLineNumber: 0,
    layout: "graph",
    meta: {},
});
const isEmptyInput = (input: unknown): boolean =>
    input == null ||
    (typeof input === "object" && Object.keys(input as Record<string, unknown>).length === 0);
const UF = (): { find: (x: string) => string; union: (a: string, b: string) => boolean } => {
    const p = new Map<string, string>();
    const find = (x: string): string => {
        if (!p.has(x)) p.set(x, x);
        let r = p.get(x) as string;
        if (r !== x) {
            r = find(r);
            p.set(x, r);
        }
        return r;
    };
    const union = (a: string, b: string): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        p.set(ra, rb);
        return true;
    };
    return { find, union };
};

type In = { vertices: string[]; edges: [string, string, number][]; bound: number };
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "graph");
        return;
    }
    const d = input as In;
    const verts = [...d.vertices];
    const list: E3[] = d.edges.map((e) => ({ a: e[0], b: e[1], w: e[2] }));
    let step = 0;
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list),
            `Degree-constrained MST on ${verts.length} vertices, ${list.length} edges with bound ${d.bound}: Kruskal scan plus a degree check.`,
            0,
        ),
        meta: { accepted: 0, totalWeight: 0 },
    };
    const order = list.map((_, i) => i).sort((x, y) => (list[x] as E3).w - (list[y] as E3).w);
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list),
            `Edges sorted by increasing weight: ${order.map((i) => (list[i] as E3).w).join(", ")}.`,
            1,
        ),
        meta: { accepted: 0, totalWeight: 0 },
    };
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list),
            `Every vertex starts with degree zero; the bound is ${d.bound}.`,
            2,
        ),
        meta: { accepted: 0, totalWeight: 0 },
    };
    const uf = UF();
    const deg = new Map<string, number>(verts.map((v) => [v, 0]));
    const mst: number[] = [];
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list),
            `If either endpoint is already at the degree bound ${d.bound}, skip the edge.`,
            3,
        ),
        meta: { accepted: 0, totalWeight: 0 },
    };
    for (const idx of order) {
        const e = list[idx] as E3;
        if (mst.length >= verts.length - 1) break;
        if ((deg.get(e.a) as number) >= d.bound || (deg.get(e.b) as number) >= d.bound) {
            yield {
                ...FR(
                    step++,
                    N(verts),
                    ME(list, new Map([[idx, "swapped"]])),
                    `Skipping ${e.a}–${e.b} (weight ${e.w}): degree bound ${d.bound} would break.`,
                    3,
                ),
                meta: {
                    accepted: mst.length,
                    totalWeight: mst.reduce((s, i) => s + (list[i] as E3).w, 0),
                },
            };
            continue;
        }
        if (uf.union(e.a, e.b)) {
            mst.push(idx);
            deg.set(e.a, (deg.get(e.a) as number) + 1);
            deg.set(e.b, (deg.get(e.b) as number) + 1);
            yield {
                ...FR(
                    step++,
                    N(verts),
                    ME(list, new Map(mst.map((i) => [i, "sorted"] as [number, EntityState]))),
                    `Adding ${e.a}–${e.b} (weight ${e.w}) to the tree: degrees stay within bound ${d.bound}.`,
                    4,
                ),
                meta: {
                    accepted: mst.length,
                    totalWeight: mst.reduce((s, i) => s + (list[i] as E3).w, 0),
                },
            };
        } else {
            yield {
                ...FR(
                    step++,
                    N(verts),
                    ME(list, new Map([[idx, "swapped"]])),
                    `Skipping ${e.a}–${e.b} (weight ${e.w}): endpoints already connected, it would form a cycle.`,
                    3,
                ),
                meta: {
                    accepted: mst.length,
                    totalWeight: mst.reduce((s, i) => s + (list[i] as E3).w, 0),
                },
            };
        }
    }
    const weight = mst.reduce((s, i) => s + (list[i] as E3).w, 0);
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list, new Map(mst.map((i) => [i, "sorted"] as [number, EntityState]))),
            `Heuristic tree weight ${weight} with max degree ${d.bound}: ${mst.map((i) => `${(list[i] as E3).a}–${(list[i] as E3).b}(${(list[i] as E3).w})`).join(", ")}.`,
            5,
        ),
        meta: { weight, totalWeight: weight, accepted: mst.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A degree-constrained spanning tree limits how many tree edges may touch each vertex. This heuristic follows Kruskal's greedy order but skips any edge that would exceed a vertex's degree bound or form a cycle. It is fast and often good, though the exact optimization problem is NP-hard.",
        invariants: [
            "No vertex exceeds its degree bound in the accepted set.",
            "Accepted edges never form a cycle because union-find rejects them.",
            "Edges are considered in nondecreasing weight order.",
        ],
        correctness:
            "Every accepted edge maintains a forest and respects the bounds, so the result is a feasible degree-bounded forest; if it spans all vertices it is a spanning tree. Because the exact problem is NP-hard, the heuristic is not guaranteed optimal, and the visualization is explicit about being a greedy approximation rather than an exact solver.",
        complexityRationale:
            "Sorting E edges dominates at O(E log E), with union-find and degree counts using O(V + E) space.",
        uses: [
            "Network design with port or interface limits per switch",
            "Layout problems where each node has a maximum fan-out",
            "A greedy baseline before exact degree-bounded optimization",
        ],
        references: [
            "Furukawa and Zhao, The Complexity of the Minimum Degree-Bounded Spanning Tree Problem (2010)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, minimum spanning trees",
        ],
        workedExample:
            "With bound 2 on a small graph, sort edges by weight and accept A-B (1), B-C (2), and C-D (3) as they join new sets without exceeding degree 2. Edges that would give a vertex a third incident tree edge are skipped, leaving a bounded-degree spanning tree.",
    },
    id: "degree-constrained-mst-heuristic",
    name: "Degree-Constrained MST Heuristic",
    category: "mst",
    complexity: { time: "O(E log E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["A", "C", 4],
            ["A", "D", 8],
        ],
        bound: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort all edges by increasing weight",
        "track the current degree of every vertex",
        "for each edge u–v in sorted order: examine it",
        "skip the edge when a degree bound would break",
        "if it joins different sets: add the edge and union",
        "done: accepted edges form a bounded-degree tree weight",
    ],
};
export default module;
