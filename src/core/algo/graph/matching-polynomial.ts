/**
 * matching-polynomial.ts – Matching Polynomial by Subset Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A matching is a set of edges with no shared endpoint. If m_k is the number of
 * k-edge matchings, the matching polynomial is
 *     μ(G, x) = Σ_k (−1)^k m_k x^(n−2k).
 * The module counts matchings by size with a DP over vertex subsets: dp[S] is
 * the number of matchings whose covered vertex set is exactly S. Processing
 * each edge once and adding it only to sets disjoint from its endpoints avoids
 * double counting.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · m) for n vertices and m edges
 *   Space: O(2^n) for the DP table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being processed is PINK (highlight).
 *   - Its endpoints are ORANGE (comparing).
 *   - Vertices covered by at least one counted matching are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - m_0 = 1 and m_1 = number of edges.
 *   - m_k = 0 for k > floor(n / 2).
 *   - The matching polynomial of a forest equals its characteristic polynomial.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

function popcount(value: number): number {
    let count = 0;
    let x = value;
    while (x > 0) {
        count += x & 1;
        x >>>= 1;
    }
    return count;
}

function polynomialToString(counts: number[], n: number): string {
    const terms: string[] = [];
    counts.forEach((count, k) => {
        if (count === 0) return;
        const degree = n - 2 * k;
        const negative = k % 2 === 1;
        const sign = negative ? " − " : terms.length > 0 ? " + " : "";
        const monomial = degree === 0 ? "" : degree === 1 ? "x" : `x^${degree}`;
        terms.push(`${sign}${count === 1 && degree > 0 ? "" : count}${monomial}`);
    });
    return terms.length > 0 ? terms.join("") : "0";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    // shortcut: the subset DP is 2^n, so only the first 16 vertices are processed;
    // lift this when the matching counts are computed without enumerating subsets.
    const allLabels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const labels = allLabels.slice(0, 16);
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const displayAdjacency: Record<string, string[]> = {};
    for (const label of labels) {
        displayAdjacency[label] = (adjacency[label] ?? []).filter((target) =>
            index.has(String(target)),
        );
    }
    const nodes = makeGraphNodes(n > 0 ? labels : ["A"]);
    const visualEdges = makeGraphEdges(displayAdjacency);
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: visualEdges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    if (n === 0) {
        yield snap("Empty graph – the only matching is the empty one.", 0);
        return;
    }
    if (allLabels.length > labels.length) {
        yield snap(
            `Input has ${allLabels.length} vertices; the subset DP is capped at ${labels.length}, so the matching polynomial is undecided.`,
            0,
            { capped: true, polynomial: "undecided" },
        );
        return;
    }

    const seen = new Set<string>();
    const algorithmEdges: Array<[number, number]> = [];
    for (const [source, neighbors] of Object.entries(adjacency)) {
        const u = index.get(source);
        if (u === undefined) continue;
        for (const target of neighbors) {
            const v = index.get(target);
            if (v === undefined || u === v) continue;
            const lo = Math.min(u, v);
            const hi = Math.max(u, v);
            const key = `${lo}-${hi}`;
            if (seen.has(key)) continue;
            seen.add(key);
            algorithmEdges.push([lo, hi]);
        }
    }
    algorithmEdges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    const size = 1 << n;
    const dp = new Array<number>(size).fill(0);
    dp[0] = 1;

    yield snap("Start with dp[empty] = 1 and no edges processed.", 0, {
        vertices: n,
        edges: algorithmEdges.length,
    });
    step += 1;

    for (const [u, v] of algorithmEdges) {
        const bitU = 1 << u;
        const bitV = 1 << v;
        for (const node of nodes) node.state = "unvisited";
        for (const edge of visualEdges) edge.state = "idle";
        const labelU = labels[u];
        const labelV = labels[v];
        const nodeU = nodes.find((node) => node.id === `node-${labelU}`);
        const nodeV = nodes.find((node) => node.id === `node-${labelV}`);
        if (nodeU) nodeU.state = "comparing";
        if (nodeV) nodeV.state = "comparing";
        for (const edge of visualEdges) {
            const ends = new Set([edge.sourceId, edge.targetId]);
            if (ends.has(`node-${labelU}`) && ends.has(`node-${labelV}`)) {
                edge.state = "highlight";
            }
        }
        yield snap(`Process edge ${labelU}–${labelV}.`, 1, { edge: `${labelU}-${labelV}` });
        step += 1;

        for (let mask = size - 1; mask >= 0; mask -= 1) {
            if (dp[mask] === 0 || (mask & bitU) !== 0 || (mask & bitV) !== 0) continue;
            dp[mask | bitU | bitV] += dp[mask];
        }

        for (let mask = 0; mask < size; mask += 1) {
            if (dp[mask] === 0) continue;
            for (let i = 0; i < n; i += 1) {
                if ((mask & (1 << i)) !== 0) nodes[i].state = "visited";
            }
        }
        yield snap(`Update every covered set disjoint from ${labelU} and ${labelV}.`, 2, {
            edge: `${labelU}-${labelV}`,
            dp: [...dp],
        });
        step += 1;
    }

    const counts = new Array<number>(Math.floor(n / 2) + 1).fill(0);
    for (let mask = 0; mask < size; mask += 1) {
        const covered = popcount(mask);
        if (covered % 2 === 0 && dp[mask] > 0) counts[covered / 2] += dp[mask];
    }

    yield snap(`Tally matchings by size: [${counts.join(", ")}].`, 3, {
        matchings: [...counts],
    });
    step += 1;

    const polynomial = polynomialToString(counts, n);
    yield snap(`Form μ(G, x) = ${polynomial}.`, 4, {
        polynomial,
        matchings: [...counts],
    });
    step += 1;

    for (const node of nodes) node.state = "sorted";
    yield snap(`Done – counted ${counts.reduce((a, b) => a + b, 0)} matchings in total.`, 5, {
        polynomial,
        matchings: [...counts],
    });
}

const module: AlgorithmModule = {
    id: "matching-polynomial",
    name: "Matching Polynomial",
    category: "graph",
    complexity: { time: "O(2^n · m)", space: "O(2^n)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "dp[empty] ← 1",
        "for each edge (u, v) of the graph",
        "for each set S disjoint from {u, v}: dp[S ∪ {u, v}] += dp[S]",
        "after all edges: m_k ← Σ dp[S] over |S| = 2k",
        "μ(G, x) ← Σ_k (−1)^k m_k x^(n−2k)",
        "done: matching counts and the matching polynomial",
    ],
    education: {
        intuition:
            "Matchings are sets of independent edges. Building them edge by edge, a DP keyed by the set of already covered vertices records how many partial matchings cover each set. Adding an edge is legal only when neither endpoint is covered, which keeps every matching counted exactly once.",
        invariants: [
            "After processing the first t edges, dp[S] counts matchings using only those edges whose covered vertex set is exactly S.",
            "Every nonzero dp[S] has even popcount, because each added edge covers two new vertices.",
            "The final m_k is the sum of dp over all sets of size 2k, so each matching contributes to exactly one term.",
        ],
        correctness:
            "Process edges in a fixed order. Any matching has a unique largest edge in that order, and removing it leaves a matching on the earlier edges covering the remaining vertices. The update adds dp[S] to dp[S ∪ {u, v}] exactly when the removed edge can extend that partial matching, so induction on the edge index shows dp holds the true counts. Summing by covered-set size gives m_k.",
        complexityRationale:
            "There are 2^n vertex subsets and each of the m edges scans all of them, giving O(2^n · m) time. The DP table is the only large structure and holds 2^n counts.",
        uses: [
            "Counting perfect and near-perfect matchings",
            "Statistical physics of monomer–dimer systems",
            "Comparing graph structure through a computable polynomial invariant",
        ],
        references: [
            "Heilmann and Lieb, Theory of monomer-dimer systems (1972)",
            "Godsil and Gutman, On the matching polynomial of a graph (1981)",
            "Lovász and Plummer, Matching Theory (1986)",
        ],
        workedExample:
            "A path on four vertices 0–1–2–3 has three edges. The matchings are: one of size 0, three of size 1, and one of size 2 (edges 0–1 and 2–3). Hence μ = x^4 − 3x^2 + 1, which also equals the characteristic polynomial of the path.",
    },
};

export default module;
