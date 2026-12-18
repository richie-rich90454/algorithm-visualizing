/**
 * split-graph-recognition.ts – Recognize a Split Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A split graph has a vertex partition into a clique and an independent set.
 * Hammer and Simeone characterized them by the degree sequence: sort the
 * degrees d1 ≥ d2 ≥ … ≥ dn, let m be the largest index with d_m ≥ m−1, and the
 * graph is split exactly when the sum of the first m degrees equals
 * m(m−1) plus the sum of the remaining degrees. When the test passes, the m
 * highest-degree vertices form the clique side and the rest the independent
 * side. This module computes the degrees, applies the condition, and then
 * verifies the proposed partition directly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2) to verify the partition (degree sort is O(V log V))
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Clique-side vertices are GREEN (path) and their internal edges GREEN.
 *   - Independent-side vertices are ORANGE (visited).
 *   - Any forbidden edge is painted RED (error) in the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Complements of split graphs are split graphs.
 *   - Split graphs are exactly the graphs that are chordal and co-chordal.
 *   - Every threshold graph is split.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C"],
    C: ["A", "B", "D", "E"],
    D: ["C"],
    E: ["C"],
};

function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const adjacent = (a: string, b: string): boolean => adjacency[a]?.includes(b) ?? false;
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

    if (labels.length === 0) {
        yield snap("Empty graph – trivially split.", 0, { isSplit: true });
        return;
    }

    const degree = (v: string): number => adjacency[v].length;
    yield snap(`Computed degrees: ${labels.map((v) => `${v}=${degree(v)}`).join(", ")}.`, 0, {
        vertices: labels.length,
    });
    step += 1;
    const sorted = [...labels].sort((a, b) => degree(b) - degree(a) || a.localeCompare(b));
    yield snap(
        `Sort vertices by degree: ${sorted.map((v) => `${v}=${degree(v)}`).join(", ")}.`,
        1,
        {
            vertices: labels.length,
        },
    );
    step += 1;

    const n = sorted.length;
    let m = 0;
    for (let i = 1; i <= n; i++) {
        if (degree(sorted[i - 1]) >= i - 1) m = i;
    }
    const cliqueSide = sorted.slice(0, m);
    const independentSide = sorted.slice(m);
    yield snap(
        `m = ${m}: clique side {${cliqueSide.join(", ")}}, independent side {${independentSide.join(", ")}}.`,
        2,
        {
            m,
            clique: cliqueSide.join(","),
            independent: independentSide.join(","),
        },
    );
    step += 1;
    let left = 0;
    for (let i = 0; i < m; i++) left += degree(sorted[i]);
    let right = m * (m - 1);
    for (let i = m; i < n; i++) right += degree(sorted[i]);

    const condition = left === right;
    yield snap(`m = ${m}: sum of top degrees ${left} vs ${right} = m(m−1) + rest.`, 3, {
        m,
        left,
        right,
        condition,
    });
    step += 1;

    let valid = condition;
    const cliqueSet = new Set(cliqueSide);
    const independentSet = new Set(independentSide);
    for (let i = 0; i < cliqueSide.length && valid; i++) {
        for (let j = i + 1; j < cliqueSide.length; j++) {
            if (!adjacent(cliqueSide[i], cliqueSide[j])) {
                valid = false;
                break;
            }
        }
    }
    for (let i = 0; i < independentSide.length && valid; i++) {
        for (let j = i + 1; j < independentSide.length; j++) {
            if (adjacent(independentSide[i], independentSide[j])) {
                valid = false;
                break;
            }
        }
    }

    for (const node of nodes) node.state = "unvisited";
    for (const edge of edges) edge.state = "idle";
    for (const v of cliqueSet) {
        const node = byId.get(`node-${v}`);
        if (node) node.state = "path";
    }
    for (const v of independentSet) {
        const node = byId.get(`node-${v}`);
        if (node) node.state = "visited";
    }
    for (const edge of edges) {
        const a = edge.sourceId.replace("node-", "");
        const b = edge.targetId.replace("node-", "");
        if (cliqueSet.has(a) && cliqueSet.has(b)) edge.state = "path";
        else if (independentSet.has(a) && independentSet.has(b)) edge.state = "error";
    }
    yield snap(
        `Verified the clique and independent sides: ${valid ? "valid" : "invalid"} split.`,
        4,
        { valid, cliqueSize: cliqueSide.length, independentSize: independentSide.length },
    );
    step += 1;
    yield snap(
        valid
            ? `Split: clique {${cliqueSide.join(", ")}} and independent set {${independentSide.join(", ")}}.`
            : "Not split: no clique/independent-set partition matches the degree test.",
        5,
        {
            isSplit: valid,
            clique: cliqueSide.join(","),
            independent: independentSide.join(","),
            m,
        },
    );
}

const module: AlgorithmModule = {
    id: "split-graph-recognition",
    name: "Split Graph Recognition",
    category: "graph",
    complexity: { time: "O(V^2)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "compute every vertex degree",
        "sort the degrees in nonincreasing order",
        "let m be the largest i with d_i ≥ i−1",
        "check sum of the first m degrees = m(m−1) + sum of the rest",
        "verify the top m vertices form a clique and the rest an independent set",
        "done: report split or not, with the partition",
    ],
    education: {
        intuition:
            "In a split graph the high-degree vertices are exactly the clique: clique vertices have edges among themselves and possibly to the independent set, while independent vertices only see the clique. That makes the degree sequence itself carry enough information to recover the partition.",
        invariants: [
            "The m highest-degree vertices are the proposed clique side.",
            "If the degree identity holds, no vertex outside the clique exceeds the degree pattern of one inside.",
            "The direct partition check is independent of the degree test and can only reject, never accept a bad partition.",
        ],
        correctness:
            "Hammer and Simeone proved that a graph is split if and only if the sorted degree sequence satisfies the identity at the index m. Their proof shows the top m vertices must be a clique and the bottom ones independent. The algorithm applies that exact test and then independently confirms both properties, so it reports split only for a genuine partition and never misses one.",
        complexityRationale:
            "Sorting degrees costs O(V log V). The partition verification inspects every pair, O(V^2), and all other work is linear in the adjacency size, so O(V^2) time and O(V + E) space for the graph and degree arrays.",
        uses: [
            "Testing structural assumptions in perfect-graph algorithms",
            "Modeling bipartite-plus-clique structures in social and biological data",
            "Preprocessing chordal and threshold graph pipelines",
        ],
        references: [
            "Hammer and Simeone, The splittance of a graph (1981)",
            "Földes and Hammer, Split graphs (1977)",
            "Golumbic, Algorithmic Graph Theory and Perfect Graphs (2004)",
        ],
        workedExample:
            "A star K1,3 has degrees 3, 1, 1, 1. Since d_1 = 3 ≥ 0 and d_2 = 1 ≥ 1 but d_3 = 1 < 2, we get m = 2. The identity becomes 3 + 1 = 2·1 + (1 + 1), that is 4 = 4, and indeed the center plus one leaf form the clique while the other two leaves are independent.",
    },
};

export default module;
