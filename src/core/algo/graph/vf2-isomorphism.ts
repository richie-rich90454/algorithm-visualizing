/**
 * vf2-isomorphism.ts – Graph Isomorphism (VF2)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * VF2 decides whether two graphs share the same structure by growing a
 * partial vertex mapping one pair at a time. Each candidate pair must pass
 * feasibility: equal degrees plus neighbor consistency (matched neighbors
 * of one map exactly onto matched neighbors of the other). Failures prune
 * the branch and backtrack. The two triangles match pair by pair with no
 * backtracking needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V!·V) worst case – factorial search with pruning
 *   Space: O(V) for the partial mapping
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Candidate pairs flash YELLOW (comparing).
 *   - The confirmed mapping turns GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No known polynomial algorithm for general graphs.
 *   - Degree and neighborhood checks prune hopeless branches early.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { g1?: Record<string, string[]>; g2?: Record<string, string[]> } | null) ?? {};
    const g1: Record<string, string[]> = task.g1 ?? { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] };
    const g2: Record<string, string[]> = task.g2 ?? { X: ["Y", "Z"], Y: ["X", "Z"], Z: ["X", "Y"] };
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
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });
    if (l1.length === 0 && l2.length === 0) {
        yield snap("Both graphs empty – trivially isomorphic.", 0);
        return;
    }
    const MAX_WORK = 100_000;
    const MAX_FRAMES = 400;
    let work = 0;
    let frames = 0;
    let capped = false;
    const emit = function* (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): Generator<VisualFrame, void, unknown> {
        if (frames >= MAX_FRAMES) return;
        yield snap(description, line, meta);
        frames += 1;
        step += 1;
    };
    const map = new Map<string, string>();
    const used = new Set<string>();
    yield* emit(
        `VF2: match G1 {${l1.join(",")}} against G2 {${l2.join(",")}} with degree pruning.`,
        0,
    );
    const feasible = (a: string, x: string): boolean => {
        if ((g1[a] ?? []).length !== (g2[x] ?? []).length) return false;
        if ((g1[a] ?? []).includes(a) !== (g2[x] ?? []).includes(x)) return false;
        for (const [u, y] of map) {
            const c1 = (g1[a] ?? []).includes(u);
            const c2 = (g2[x] ?? []).includes(y);
            if (c1 !== c2) return false;
        }
        return true;
    };
    const assign = function* (): Generator<VisualFrame, boolean, unknown> {
        if (map.size === l1.length) return true;
        const a = l1.find((v) => !map.has(v)) as string;
        yield* emit(`Next G1 vertex ${a}: comparing against unused G2 vertices.`, 1, {
            matched: map.size,
        });
        for (const x of l2) {
            if (used.has(x) || !feasible(a, x)) continue;
            work += 1;
            if (work > MAX_WORK) {
                capped = true;
                return false;
            }
            map.set(a, x);
            used.add(x);
            setN(`1${a}`, "comparing");
            setN(`2${x}`, "comparing");
            yield* emit(
                `Match ${a}↔${x}: degrees ${(g1[a] ?? []).length}, neighborhoods consistent.`,
                2,
                { matched: map.size },
            );
            if (yield* assign()) return true;
            map.delete(a);
            used.delete(x);
            yield* emit(`No completion for ${a}↔${x}: undo the pair and try another.`, 3, {
                matched: map.size,
            });
            if (capped) return false;
        }
        return false;
    };
    const iso = l1.length === l2.length ? yield* assign() : false;
    const verdict: boolean | "undecided" = iso ? true : capped ? "undecided" : false;
    yield snap(
        `Mapping covers ${map.size} of ${l1.length} vertices – search finished${
            capped ? " at the work cap" : ""
        }.`,
        3,
        { matched: map.size, capped },
    );
    step += 1;
    for (const [a, x] of map) {
        setN(`1${a}`, "path");
        setN(`2${x}`, "path");
    }
    yield snap(
        iso
            ? `Isomorphic: ${[...map.entries()].map(([a, x]) => `${a}↔${x}`).join(", ")}.`
            : capped
              ? "Undecided: the search hit its work cap before finishing."
              : "Not isomorphic: every mapping fails.",
        4,
        { isomorphic: verdict },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "VF2 decides whether two graphs have the same structure by growing a partial mapping one vertex pair at a time. A candidate pair is feasible when degrees match and already-mapped neighbors correspond consistently. Infeasible pairs prune the branch, and success means the mapping covers the whole first graph.",
        invariants: [
            "The partial mapping is one-to-one between vertices of the two graphs.",
            "Adjacency between mapped vertices is preserved in both directions.",
            "A pair failing degree or neighbor checks cannot extend to an isomorphism.",
        ],
        correctness:
            "Every extension preserves the mapped subgraph isomorphism, so a complete mapping is a full isomorphism. Feasibility rules only reject pairs that cannot satisfy adjacency or degree requirements, so pruning never discards a valid isomorphism. Exhaustive backtracking therefore finds one iff the graphs are isomorphic; if the work cap is reached first the search reports undecided instead of a wrong verdict.",
        complexityRationale:
            "The worst case tries up to O(V!) pairings with O(V) checks each, but feasibility pruning makes typical graphs much cheaper; the partial mapping uses O(V) space.",
        uses: [
            "Testing graph isomorphism in cheminformatics and pattern matching",
            "Canonical labeling and database graph queries",
            "Checking structural equivalence of compiled graphs",
        ],
        references: [
            "Cordella et al., A (Sub)Graph Isomorphism Algorithm for Matching Large Graphs (2004)",
            "Ullmann, An Algorithm for Subgraph Isomorphism (1976)",
        ],
        workedExample:
            "The two triangles each have all degrees equal to two, so mapping A to X passes. Every subsequent neighbor check also passes because both graphs are complete on three vertices, giving the isomorphism A-X, B-Y, C-Z with no backtracking.",
    },
    id: "vf2-isomorphism",
    name: "Graph Isomorphism (VF2)",
    category: "graph",
    complexity: { time: "O(V!·V)", space: "O(V)" },
    defaultInput: {
        g1: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
        g2: { X: ["Y", "Z"], Y: ["X", "Z"], Z: ["X", "Y"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with an empty partial mapping between G1 and G2",
        "pick the next unmapped G1 vertex and compare G2 candidates",
        "accept a pair passing degree and neighbor checks",
        "stop when the mapping covers G1 or no feasible pair remains",
        "done: a full isomorphism such as A↔X, B↔Y, C↔Z, or a mismatch",
    ],
};

export default module;
