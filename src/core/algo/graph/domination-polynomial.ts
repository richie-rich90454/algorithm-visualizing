/**
 * domination-polynomial.ts – Domination Polynomial by Subset Enumeration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dominating set S is a vertex set such that every vertex is either in S or
 * adjacent to a vertex of S. If d_k counts the dominating sets of size k, the
 * domination polynomial is
 *     D(G, x) = Σ_k d_k x^k.
 * The module enumerates every vertex subset, marks the vertices it dominates,
 * and increments the count for its size whenever all vertices are covered.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · n)
 *   Space: O(n) beyond the output counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in the current subset are ORANGE (comparing).
 *   - Vertices dominated by that subset are BLUE (visited).
 *   - A subset that dominates everything turns GREEN (sorted) for one frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - d_0 = 1 only for the empty graph; otherwise D(G, 0) = 0.
 *   - The smallest k with d_k > 0 is the domination number γ(G).
 *   - D(G, 1) is the total number of dominating sets.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "E"],
    D: ["B", "F"],
    E: ["C", "F"],
    F: ["D", "E"],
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

function polynomialToString(counts: number[]): string {
    const terms: string[] = [];
    for (let k = counts.length - 1; k >= 0; k -= 1) {
        const count = counts[k];
        if (count === 0) continue;
        const monomial = k === 0 ? "" : k === 1 ? "x" : `x^${k}`;
        terms.push(`${count === 1 && k > 0 ? "" : count}${monomial}`);
    }
    return terms.length > 0 ? terms.join(" + ") : "0";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const nodes = makeGraphNodes(n > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    if (n === 0) {
        yield snap("Empty graph – the empty set dominates vacuously.", 0);
        return;
    }

    const index = new Map(labels.map((label, i) => [label, i]));
    const neighborMask = new Array<number>(n).fill(0);
    for (const [source, neighbors] of Object.entries(adjacency)) {
        const u = index.get(source);
        if (u === undefined) continue;
        for (const target of neighbors) {
            const v = index.get(target);
            if (v === undefined || u === v) continue;
            neighborMask[u] |= 1 << v;
            neighborMask[v] |= 1 << u;
        }
    }

    const counts = new Array<number>(n + 1).fill(0);
    const full = (1 << n) - 1;

    yield snap("Start with every domination count d_k equal to zero.", 0, { vertices: n });
    step += 1;
    yield snap(`Enumerate all ${1 << n} vertex subsets of the graph.`, 1);
    step += 1;

    const MAX_VERTICES = 16;
    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exhaustive subset enumeration is capped at ${MAX_VERTICES}.`,
            1,
            { capped: true },
        );
        return;
    }

    for (let mask = 0; mask <= full; mask += 1) {
        let dominated = mask;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) dominated |= neighborMask[i];
        }
        for (const node of nodes) node.state = "unvisited";
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) nodes[i].state = "comparing";
            else if ((dominated & (1 << i)) !== 0) nodes[i].state = "visited";
        }
        yield snap(
            `Subset {${labels.filter((_, i) => (mask & (1 << i)) !== 0).join(", ")}} dominates ${popcount(dominated)} vertices.`,
            2,
            {
                mask,
                dominated,
                size: popcount(mask),
            },
        );
        step += 1;

        if (dominated === full) {
            const size = popcount(mask);
            counts[size] += 1;
            for (const node of nodes) node.state = "sorted";
            yield snap(`It dominates everything – increment d_${size} to ${counts[size]}.`, 3, {
                mask,
                size,
                counts: [...counts],
            });
            step += 1;
        }
    }

    yield snap("Every subset has been classified.", 4, { counts: [...counts] });
    step += 1;

    const polynomial = polynomialToString(counts);
    for (const node of nodes) node.state = "sorted";
    yield snap(`D(G, x) = ${polynomial}.`, 5, {
        polynomial,
        counts: [...counts],
        dominatingSets: counts.reduce((a, b) => a + b, 0),
    });
}

const module: AlgorithmModule = {
    id: "domination-polynomial",
    name: "Domination Polynomial",
    category: "graph",
    complexity: { time: "O(2^n · n)", space: "O(n)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "d_k ← 0 for every k",
        "for each vertex subset S of {0, …, n−1}",
        "D ← S ∪ (neighbors of every vertex in S)",
        "if D is all vertices: d_|S| ← d_|S| + 1",
        "repeat for all 2^n subsets",
        "done: D(G, x) = Σ_k d_k x^k",
    ],
    education: {
        intuition:
            "Every subset either dominates the graph or it does not. Testing domination is cheap: start with the chosen vertices, add all their neighbors, and compare the result with the full vertex set. Grouping the successful subsets by size produces the domination polynomial.",
        invariants: [
            "The set D always contains S and every vertex adjacent to S.",
            "A subset is counted exactly once, in the bucket indexed by its own size.",
            "After the loop, d_k equals the number of dominating sets of size k.",
        ],
        correctness:
            "The enumeration visits every subset once. For a subset S, D is precisely the closed neighborhood union N[S], so D equals the full vertex set exactly when S is dominating. Incrementing d_|S| for exactly those subsets makes the final array the coefficient vector of D(G, x).",
        complexityRationale:
            "There are 2^n subsets and each takes O(n) work to union neighbor masks and count bits. The counts array uses O(n) space; the graph itself is the input.",
        uses: [
            "Computing the domination number as the first nonzero coefficient",
            "Comparing domination structure across graph families",
            "Teaching exponential enumeration and bitmask representations",
        ],
        references: [
            "Alikhani and Peng, Introduction to domination polynomial of a graph (2009)",
            "Haynes, Hedetniemi, and Slater, Fundamentals of Domination in Graphs (1998)",
        ],
        workedExample:
            "For a path A–B–C, the dominating sets are {B}, {A, B}, {B, C}, {A, C}, and {A, B, C}. Grouping by size gives d_1 = 1, d_2 = 3, d_3 = 1, so D = x + 3x^2 + x^3. The domination number is the smallest degree with a nonzero coefficient, namely 1.",
    },
};

export default module;
