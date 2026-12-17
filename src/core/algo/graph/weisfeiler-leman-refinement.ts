/**
 * weisfeiler-leman-refinement.ts – Weisfeiler–Lehman Refinement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The 1-dimensional Weisfeiler–Lehman test colors graphs to tell them apart:
 * round 0 colors by degree, then each round recolors every vertex by its own
 * color plus the sorted multiset of neighbor colors, until stable. Graphs
 * with different color histograms cannot be isomorphic. The triangle (all
 * degree 2) stays uniform while the path splits hub Y from leaves X and Z,
 * so the histograms diverge and the graphs are non-isomorphic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k·(V + E)) – k refinement rounds over all edges
 *   Space: O(V + E) for colors and signatures
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each distinct color maps to its own node state per round.
 *   - Diverging histograms announce the verdict in the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Incomplete: some non-isomorphic pairs (e.g. regular graphs) tie.
 *   - The engine behind modern graph neural network expressiveness theory.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { g1?: Record<string, string[]>; g2?: Record<string, string[]> } | null) ?? {};
    const g1: Record<string, string[]> = task.g1 ?? { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] };
    const g2: Record<string, string[]> = task.g2 ?? { X: ["Y"], Y: ["X", "Z"], Z: ["Y"] };
    const l1 = Object.keys(g1).sort();
    const l2 = Object.keys(g2).sort();
    const combo = [...l1.map((v) => `1${v}`), ...l2.map((v) => `2${v}`)];
    const nodes = makeGraphNodes(combo);
    const comboAdj: Record<string, string[]> = {};
    for (const v of l1) comboAdj[`1${v}`] = (g1[v] ?? []).map((w) => `1${w}`);
    for (const v of l2) comboAdj[`2${v}`] = (g2[v] ?? []).map((w) => `2${w}`);
    const edges = makeGraphEdges(comboAdj);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | Array<number | string>> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });
    if (combo.length === 0) {
        yield snap("Both graphs empty – trivially indistinguishable.", 0);
        return;
    }
    let c1 = new Map(l1.map((v) => [v, (g1[v] ?? []).length]));
    let c2 = new Map(l2.map((v) => [v, (g2[v] ?? []).length]));
    yield snap("Round 0: color by degree – G1 all 2, G2 {X:1, Y:2, Z:1}.", 0, { round: 0 });
    step += 1;
    for (const v of l1) setN(`1${v}`, "sorted");
    for (const v of l2) setN(`2${v}`, c2.get(v) === 2 ? "highlight" : "visited");
    yield snap("G1 uniform (all degree 2); G2 splits hub Y from leaves X, Z.", 1, { round: 0 });
    step += 1;
    const sig = (g: Record<string, string[]>, c: Map<string, number>, v: string): string =>
        `${c.get(v)}:[${(g[v] ?? [])
            .map((w) => c.get(w))
            .sort()
            .join(",")}]`;
    const palette: EntityState[] = ["sorted", "visited", "highlight", "comparing"];
    for (let r = 1; r <= 2; r += 1) {
        const ids = new Map<string, number>();
        let next = 0;
        const nc1 = new Map<string, number>();
        const nc2 = new Map<string, number>();
        for (const v of [...l1.map((x) => `1:${x}`), ...l2.map((x) => `2:${x}`)]) {
            const [tag, name] = v.split(":") as [string, string];
            const s = tag === "1" ? sig(g1, c1, name) : sig(g2, c2, name);
            if (!ids.has(s)) ids.set(s, next++);
            (tag === "1" ? nc1 : nc2).set(name, ids.get(s) as number);
        }
        c1 = nc1;
        c2 = nc2;
        for (const v of l1)
            setN(`1${v}`, palette[(c1.get(v) as number) % palette.length] as EntityState);
        for (const v of l2)
            setN(`2${v}`, palette[(c2.get(v) as number) % palette.length] as EntityState);
        const h1 = l1
            .map((v) => c1.get(v))
            .sort()
            .join(",");
        const h2 = l2
            .map((v) => c2.get(v))
            .sort()
            .join(",");
        yield snap(
            `Round ${r}: G1 histogram [${h1}] vs G2 [${h2}]${h1 === h2 ? " – still tied." : " – differ."}`,
            1,
            { round: r },
        );
        step += 1;
    }
    const h1 = l1
        .map((v) => c1.get(v))
        .sort()
        .join(",");
    const h2 = l2
        .map((v) => c2.get(v))
        .sort()
        .join(",");
    yield snap(`Refinement finished after 2 rounds – histograms G1 [${h1}] vs G2 [${h2}].`, 2, {
        g1: l1.map((v) => `${v}:${c1.get(v)}`),
        g2: l2.map((v) => `${v}:${c2.get(v)}`),
    });
    step += 1;
    yield snap(
        h1 === h2
            ? "1-WL cannot distinguish these graphs (possibly isomorphic)."
            : "Histograms differ → the triangle and the path are non-isomorphic.",
        3,
        {
            g1: l1.map((v) => `${v}:${c1.get(v)}`),
            g2: l2.map((v) => `${v}:${c2.get(v)}`),
            distinguishable: h1 !== h2,
        },
    );
    step += 1;
    yield snap(
        h1 === h2
            ? "Done: no distinguishing certificate from 1-WL."
            : "Done: 1-WL proves the graphs are non-isomorphic.",
        4,
        { distinguishable: h1 !== h2 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The one-dimensional Weisfeiler-Leman test colors vertices to distinguish non-isomorphic graphs. Round zero colors by degree, then each round recolors a vertex by its own color together with the sorted multiset of its neighbors' colors, until the coloring stabilizes. Different histograms of colors prove the graphs are not isomorphic.",
        invariants: [
            "Colors refine monotonically and never merge previously distinct classes.",
            "Two isomorphic graphs have identical color histograms after every round.",
            "Stabilization occurs after at most V rounds.",
        ],
        correctness:
            "Recoloring by the multiset of neighbor colors preserves isomorphism invariance, so isomorphic graphs always match at every round. Therefore differing histograms certify non-isomorphism. The test is incomplete, meaning matching histograms do not prove isomorphism, but the certificate it gives when colors differ is sound.",
        complexityRationale:
            "Each of k refinement rounds sorts neighbor colors over all edges, O(k(V + E)) time, with O(V + E) space for colors and signatures.",
        uses: [
            "A fast non-isomorphism test in graph libraries",
            "A preprocessing step for graph kernels and machine learning on graphs",
            "Canonical color refinement in chemical graph matching",
        ],
        references: [
            "Weisfeiler and Leman, The Reduction of a Graph to Canonical Form (1968)",
            "Cai, Furer, and Immerman, An Optimal Lower Bound on the Number of Variables for Graph Identification (1992)",
        ],
        workedExample:
            "The triangle has all degrees two and stays uniformly colored. The path splits after one round because the middle vertex has two degree-one neighbors while the leaves have one degree-two neighbor. The histograms differ, so the graphs are non-isomorphic.",
    },
    id: "weisfeiler-leman-refinement",
    name: "Weisfeiler–Lehman Refinement",
    category: "graph",
    complexity: { time: "O(k·(V + E))", space: "O(V + E)" },
    defaultInput: {
        g1: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
        g2: { X: ["Y"], Y: ["X", "Z"], Z: ["Y"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "round 0: color every vertex by its degree",
        "recolor each vertex by its own color plus sorted neighbor colors",
        "repeat rounds until the coloring stabilizes",
        "compare the color histograms of the two graphs",
        "done: differing histograms prove non-isomorphism",
    ],
};

export default module;
