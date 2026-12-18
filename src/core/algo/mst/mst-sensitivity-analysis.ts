/**
 * mst-sensitivity-analysis.ts – MST Sensitivity Analysis.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sensitivity analysis asks how far each edge weight can move before the MST
 * changes. For a tree edge, the limit is the cheapest non-tree edge crossing
 * its cut; for a non-tree edge, it is the heaviest tree edge on its path. The
 * demo reports both tolerances so students see the cut and cycle properties.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V E) – each edge triggers a small search
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under test is YELLOW (comparing).
 *   - The reference MST turns GREEN (sorted) in the final frame.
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

type In = { vertices: string[]; edges: [string, string, number][] };
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "graph");
        return;
    }
    const d = input as In;
    const verts = [...d.vertices];
    const list: E3[] = d.edges.map((e) => ({ a: e[0], b: e[1], w: e[2] }));
    let step = 0;
    const tree: number[] = [];
    {
        const parent = new Map<string, string>(verts.map((v) => [v, v]));
        const find = (x: string): string => {
            let r = x;
            while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
            return r;
        };
        const byWeight = list
            .map((_, i) => i)
            .sort((x, y) => (list[x] as E3).w - (list[y] as E3).w || x - y);
        for (const i of byWeight) {
            const edge = list[i] as E3;
            const ra = find(edge.a);
            const rb = find(edge.b);
            if (ra === rb) continue;
            parent.set(ra, rb);
            tree.push(i);
            if (tree.length === verts.length - 1) break;
        }
    }
    const inTree = new Set<number>(tree);
    const treeWeight = tree.reduce((sum, i) => sum + ((list[i] as E3)?.w ?? 0), 0);
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list),
            `Sensitivity of the MST on ${verts.length} vertices, ${list.length} edges: reference tree [${tree.join(", ")}], weight ${treeWeight}.`,
            0,
        ),
        meta: { accepted: tree.length, totalWeight: treeWeight },
    };
    const adj = new Map<string, Array<{ to: string; i: number }>>();
    for (const v of verts) adj.set(v, []);
    for (const i of tree) {
        const e = list[i] as E3;
        adj.get(e.a)?.push({ to: e.b, i });
        adj.get(e.b)?.push({ to: e.a, i });
    }
    const sideOf = (from: string, banned: number): Set<string> => {
        const seen = new Set<string>([from]);
        const q = [from];
        while (q.length > 0) {
            const u = q.shift() as string;
            for (const nb of adj.get(u) ?? [])
                if (nb.i !== banned && !seen.has(nb.to)) {
                    seen.add(nb.to);
                    q.push(nb.to);
                }
        }
        return seen;
    };
    const pathMax = (s: string, t: string): number => {
        const prev = new Map<string, { p: string; w: number }>();
        const q = [s];
        prev.set(s, { p: "", w: 0 });
        while (q.length > 0) {
            const u = q.shift() as string;
            for (const nb of adj.get(u) ?? []) {
                const e = list[nb.i] as E3;
                if (!prev.has(nb.to)) {
                    prev.set(nb.to, { p: u, w: e.w });
                    q.push(nb.to);
                }
            }
        }
        let m = 0;
        let c = t;
        while (c !== s) {
            const pr = prev.get(c);
            if (!pr) break;
            m = Math.max(m, pr.w);
            c = pr.p;
        }
        return m;
    };
    let treeFrame = 0;
    for (const i of tree) {
        const e = list[i] as E3;
        const side = sideOf(e.a, i);
        let best = Infinity;
        for (let j = 0; j < list.length; j += 1) {
            if (inTree.has(j)) continue;
            const c = list[j] as E3;
            if (side.has(c.a) !== side.has(c.b)) best = Math.min(best, c.w);
        }
        yield {
            ...FR(
                step++,
                N(verts),
                ME(list, new Map([[i, "comparing"]])),
                `Tree edge ${e.a}–${e.b} (weight ${e.w}) can rise by ${best - e.w} (up to ${best}) before leaving the MST.`,
                treeFrame++ === 0 ? 1 : 2,
            ),
            meta: { accepted: tree.length, totalWeight: treeWeight },
        };
    }
    for (let j = 0; j < list.length; j += 1) {
        if (inTree.has(j)) continue;
        const e = list[j] as E3;
        const m = pathMax(e.a, e.b);
        yield {
            ...FR(
                step++,
                N(verts),
                ME(list, new Map([[j, "comparing"]])),
                `Non-tree edge ${e.a}–${e.b} (weight ${e.w}) can drop by ${e.w - m} (down to ${m}) before entering the MST.`,
                3,
            ),
            meta: { accepted: tree.length, totalWeight: treeWeight },
        };
    }
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list, new Map(tree.map((i) => [i, "sorted"] as [number, EntityState]))),
            `Tolerances: a tree edge can rise to the cheapest edge crossing its cut; a non-tree edge can drop to the heaviest edge on its tree path. MST weight ${treeWeight} stays inside these ranges.`,
            4,
        ),
        meta: { weight: treeWeight, totalWeight: treeWeight, accepted: tree.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sensitivity analysis asks how far an edge weight can change before the minimum spanning tree changes. For a tree edge the limit is determined by the cheapest non-tree edge crossing its cut; for a non-tree edge it is the heaviest tree edge on the path it would form. These tolerances bracket how stable the MST is.",
        invariants: [
            "Removing a tree edge defines a cut that some non-tree edge must cross.",
            "Adding a non-tree edge creates a unique cycle with the tree.",
            "A weight change within tolerance leaves the MST unchanged.",
        ],
        correctness:
            "A tree edge stays in the MST as long as it is no heavier than the cheapest edge crossing its cut, giving its upward tolerance. A non-tree edge can enter only when it becomes lighter than the heaviest edge on its tree path, giving its downward tolerance. These cycle and cut properties are exactly the MST optimality conditions.",
        complexityRationale:
            "Each of the E edges triggers a small cut or path search costing O(V + E), giving O(V E) time and O(V + E) space for the tree and adjacency.",
        uses: [
            "Robustness analysis of network designs under changing costs",
            "Reoptimization after a single edge weight update",
            "Teaching the cut and cycle properties of MSTs",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, MST chapter",
            "Ahuja, Magnanti, and Orlin, Network Flows, sensitivity analysis",
        ],
        workedExample:
            "If tree edge B-C of weight 2 has a crossing non-tree edge of weight 4, B-C can rise by 2 before it should be swapped out. Conversely a non-tree edge of weight 8 whose tree path contains an edge of weight 3 cannot enter unless its weight drops below 3.",
    },
    id: "mst-sensitivity-analysis",
    name: "MST Sensitivity Analysis",
    category: "mst",
    complexity: { time: "O(V E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["A", "C", 4],
            ["A", "D", 8],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the MST and record its total weight",
        "for each tree edge: find the cheapest crossing cut edge",
        "record how far the tree edge can rise before swapping",
        "for each non-tree edge: find the max edge on its path and how far it can drop",
        "done: tolerances bracket the MST total weight stability",
    ],
};
export default module;
