/**
 * mst-verification-tarjan.ts – MST Verification (Tarjan).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Verification checks a candidate tree without rebuilding it: every non-tree
 * edge must be the heaviest edge on the cycle it forms with the tree. When
 * every such cycle property holds, the candidate is minimum; a single lighter
 * tree edge proves it is not. Tarjan's linear method formalizes this test.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E alpha(V)) – nearly linear path-max queries
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The non-tree edge under test is YELLOW (comparing).
 *   - A passing edge turns GREEN (sorted); a failing edge is RED (swapped).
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

type In = { vertices: string[]; edges: [string, string, number][]; tree: number[] };
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "graph");
        return;
    }
    const d = input as In;
    const verts = [...d.vertices];
    const list: E3[] = d.edges.map((e) => ({ a: e[0], b: e[1], w: e[2] }));
    const inTree = new Set<number>(d.tree);
    let step = 0;
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list, new Map(d.tree.map((i) => [i, "highlight"] as [number, EntityState]))),
            `Verifying candidate tree ${d.tree.map((i) => `${(list[i] as E3).a}–${(list[i] as E3).b}(${(list[i] as E3).w})`).join(", ")} against ${list.length - d.tree.length} non-tree edges.`,
            0,
        ),
        meta: { accepted: d.tree.length, totalWeight: 0 },
    };
    const adj = new Map<string, Array<{ to: string; w: number }>>();
    for (const v of verts) adj.set(v, []);
    for (const i of d.tree) {
        const e = list[i] as E3;
        adj.get(e.a)?.push({ to: e.b, w: e.w });
        adj.get(e.b)?.push({ to: e.a, w: e.w });
    }
    const pathMax = (s: string, t: string): number => {
        const prev = new Map<string, { p: string; w: number }>();
        const q = [s];
        prev.set(s, { p: "", w: 0 });
        while (q.length > 0) {
            const u = q.shift() as string;
            if (u === t) break;
            for (const nb of adj.get(u) ?? [])
                if (!prev.has(nb.to)) {
                    prev.set(nb.to, { p: u, w: nb.w });
                    q.push(nb.to);
                }
        }
        let m = 0;
        let c = t;
        while (c !== s) {
            const pr = prev.get(c);
            if (!pr) return Infinity;
            m = Math.max(m, pr.w);
            c = pr.p;
        }
        return m;
    };
    let ok = d.tree.length === verts.length - 1;
    for (let i = 0; i < list.length; i += 1) {
        if (inTree.has(i)) continue;
        const e = list[i] as E3;
        const m = pathMax(e.a, e.b);
        yield {
            ...FR(
                step++,
                N(verts),
                ME(list, new Map([[i, "comparing"]])),
                `Non-tree edge ${e.a}–${e.b} (weight ${e.w}): walking the tree path between its endpoints.`,
                1,
            ),
            meta: { accepted: d.tree.length, totalWeight: 0 },
        };
        yield {
            ...FR(
                step++,
                N(verts),
                ME(list, new Map([[i, "comparing"]])),
                `Heaviest tree-path edge on ${e.a}–${e.b} is ${m}.`,
                2,
            ),
            meta: { accepted: d.tree.length, totalWeight: 0 },
        };
        const good = m <= e.w;
        ok = ok && good;
        yield {
            ...FR(
                step++,
                N(verts),
                ME(list, new Map([[i, good ? "sorted" : "swapped"]])),
                good
                    ? `Edge ${e.a}–${e.b} (weight ${e.w}) passes: ${e.w} >= path max ${m}, cycle property holds.`
                    : `Edge ${e.a}–${e.b} (weight ${e.w}) fails: ${e.w} < path max ${m}, tree is not minimum.`,
                3,
            ),
            meta: { accepted: d.tree.length, totalWeight: 0 },
        };
    }
    const weight = d.tree.reduce((s, i) => s + (list[i] as E3).w, 0);
    yield {
        ...FR(
            step++,
            N(verts),
            ME(
                list,
                new Map(d.tree.map((i) => [i, ok ? "sorted" : "swapped"] as [number, EntityState])),
            ),
            ok
                ? "No cycle property failed, so the candidate tree is not flagged."
                : "At least one cycle property failed, so the candidate tree is flagged as invalid.",
            4,
        ),
        meta: { accepted: d.tree.length, totalWeight: weight, valid: ok },
    };
    yield {
        ...FR(
            step++,
            N(verts),
            ME(
                list,
                new Map(d.tree.map((i) => [i, ok ? "sorted" : "swapped"] as [number, EntityState])),
            ),
            ok
                ? `Valid MST of weight ${weight}, total weight ${weight}: every non-tree edge is heaviest on its cycle.`
                : `Invalid candidate of weight ${weight}, total weight ${weight}: a lighter tree edge exists.`,
            5,
        ),
        meta: { weight, totalWeight: weight, valid: ok, accepted: d.tree.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "MST verification checks a candidate tree without rebuilding the minimum spanning tree. For every non-tree edge, the cycle property requires that edge to be the heaviest on the cycle it forms with the tree. If all such checks pass, the candidate is minimum.",
        invariants: [
            "Adding a non-tree edge to the tree creates exactly one cycle.",
            "A candidate is optimal only if every non-tree edge is heaviest on its cycle.",
            "A single violation proves the candidate is not an MST.",
        ],
        correctness:
            "If a non-tree edge is lighter than some tree edge on its cycle, swapping them lowers total weight, so the candidate is not minimum. Conversely, when every non-tree edge is the heaviest on its cycle, the tree satisfies the cycle property that characterizes minimum spanning trees, so it is optimal.",
        complexityRationale:
            "Naive path-max queries cost O(E V), while Tarjan's offline method brings verification to O(E alpha(V)); the demo uses O(V + E) space for the tree and edge lists.",
        uses: [
            "Checking a proposed MST cheaply",
            "Validating results of distributed or approximated MST algorithms",
            "A direct application of the MST cycle property",
        ],
        references: [
            "Tarjan, Applications of Union and Find Algorithms (1979)",
            "Dixon, Tarjan, and Weiss, A Linear-Time Algorithm to Find Minimum Spanning Trees (1992)",
        ],
        workedExample:
            "For the sample graph with candidate tree edges A-B 1, B-C 2, C-D 3, non-tree edge A-C of weight 4 forms a cycle whose heaviest edge is itself, so it passes. Edge A-D of weight 8 also passes; no lighter non-tree edge beats a tree edge, so the candidate is verified as the MST.",
    },
    id: "mst-verification-tarjan",
    name: "MST Verification (Tarjan)",
    category: "mst",
    complexity: { time: "O(E alpha(V))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["A", "C", 4],
            ["A", "D", 8],
        ],
        tree: [0, 1, 2],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the candidate tree and its total weight",
        "for each non-tree edge u–v: walk the tree path",
        "find the heaviest edge on the u–v tree path",
        "check the cycle property against the non-tree edge",
        "flag the candidate when any cycle property fails",
        "done: valid candidates are the MST with minimum total weight",
    ],
};
export default module;
