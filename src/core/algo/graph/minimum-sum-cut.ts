/**
 * minimum-sum-cut.ts – Minimum Sum Cut by Subset Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a vertex ordering, the cut at position i is the number of edges with
 * exactly one endpoint among the first i vertices. The sum cut adds those
 * cuts over all positions, so it rewards orderings whose prefixes have small
 * boundaries. This module computes the exact minimum with a subset DP:
 * f(S) = δ(S) + min over v in S of f(S without v), where δ(S) is the cut of
 * the prefix S. There are 2^n subsets, so the DP is practical for small n
 * and gives both the optimal value and an optimal ordering.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · (n + E)) - every subset tries each vertex and counts its cut
 *   Space: O(2^n) for the DP table and the choices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices inside the current prefix are ORANGE (visited).
 *   - The vertex that attains the minimum is YELLOW (comparing).
 *   - The final ordering is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C", "D"],
    C: ["A", "B", "E"],
    D: ["B", "E", "F"],
    E: ["C", "D", "F"],
    F: ["D", "E"],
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
    const labels = Object.keys(adjacency).slice(0, 10);
    const allLabels = Object.keys(adjacency);
    const keep = new Set(labels);
    const restricted: Record<string, string[]> = {};
    for (const label of labels)
        restricted[label] = (adjacency[label] ?? []).filter((v) => keep.has(v));
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(restricted);

    const pairs: Array<[number, number]> = [];
    for (const [u, neighbors] of Object.entries(restricted)) {
        for (const v of neighbors) {
            const i = index.get(u);
            const j = index.get(v);
            if (i !== undefined && j !== undefined && i < j) pairs.push([i, j]);
        }
    }

    const size = 1 << n;
    const cut = new Array<number>(size).fill(0);
    for (let mask = 0; mask < size; mask += 1) {
        let count = 0;
        for (const [i, j] of pairs) {
            if (((mask >> i) & 1) !== ((mask >> j) & 1)) count += 1;
        }
        cut[mask] = count;
    }

    const dp = new Array<number>(size).fill(Number.POSITIVE_INFINITY);
    const choice = new Array<number>(size).fill(-1);
    dp[0] = 0;
    for (let mask = 1; mask < size; mask += 1) {
        let best = Number.POSITIVE_INFINITY;
        let bestVertex = -1;
        for (let v = 0; v < n; v += 1) {
            if (((mask >> v) & 1) === 0) continue;
            const candidate = dp[mask ^ (1 << v)] ?? Number.POSITIVE_INFINITY;
            if (candidate < best) {
                best = candidate;
                bestVertex = v;
            }
        }
        dp[mask] = best + (cut[mask] ?? 0);
        choice[mask] = bestVertex;
    }

    const full = size - 1;
    const order: string[] = [];
    const cutSequence: number[] = [];
    {
        let mask = full;
        while (mask > 0) {
            const v = choice[mask] as number;
            order.unshift(labels[v] as string);
            cutSequence.unshift(cut[mask] ?? 0);
            mask ^= 1 << v;
        }
    }

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node, state: states.get(node.label) ?? "unvisited" })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const subsetLabels = (mask: number) =>
        labels.filter((_, i) => ((mask >> i) & 1) === 1).join(",");
    const subsetStates = (mask: number, current = -1): Map<string, EntityState> => {
        const states = new Map<string, EntityState>();
        labels.forEach((label, i) => {
            states.set(
                label,
                i === current ? "comparing" : ((mask >> i) & 1) === 1 ? "visited" : "unvisited",
            );
        });
        return states;
    };

    yield snapshot("Index the vertices and read the edges.", 0, new Map(), {
        vertices: n,
        edges: pairs.length,
    });
    step += 1;
    if (allLabels.length > labels.length) {
        yield snapshot(
            `Input has ${allLabels.length} vertices; the exact subset DP is capped at ${labels.length}, so the minimum sum cut is undecided.`,
            7,
            new Map(),
            { bestCost: "undecided", capped: true },
        );
        return;
    }

    yield snapshot(`Cut sizes δ(S) computed for all ${size} subsets.`, 1, new Map(), {
        subsets: size,
        emptyCut: cut[0] ?? 0,
        fullCut: cut[full] ?? 0,
    });
    step += 1;

    yield snapshot("The empty prefix has cost 0.", 2, new Map(), { cost: 0 });
    step += 1;

    for (let threshold = 1; threshold <= n; threshold += 1) {
        let bestMask = -1;
        let bestCost = Number.POSITIVE_INFINITY;
        for (let mask = 1; mask < size; mask += 1) {
            let bits = 0;
            for (let v = 0; v < n; v += 1) if (((mask >> v) & 1) === 1) bits += 1;
            if (bits !== threshold) continue;
            if ((dp[mask] ?? 0) < bestCost) {
                bestCost = dp[mask] ?? 0;
                bestMask = mask;
            }
        }
        if (bestMask < 0) continue;
        const chosen = choice[bestMask] as number;
        const lines = threshold === 1 ? [3, 4, 5] : [4];
        for (const line of lines) {
            const text =
                line === 3
                    ? `Start subsets of size ${threshold}.`
                    : line === 4
                      ? `Size ${threshold}: best prefix {${subsetLabels(bestMask)}} has f = ${bestCost}.`
                      : `Size ${threshold}: the minimum is attained by adding ${labels[chosen]}.`;
            yield snapshot(text, line, subsetStates(bestMask, chosen), {
                subsetSize: threshold,
                subset: subsetLabels(bestMask),
                cost: bestCost,
                choice: labels[chosen] as string,
            });
            step += 1;
        }
    }

    let prefix = "";
    for (let i = 0; i < order.length; i += 1) {
        prefix = prefix.length === 0 ? (order[i] as string) : `${prefix},${order[i]}`;
        const mask = order
            .slice(0, i + 1)
            .reduce((acc, label) => acc | (1 << (index.get(label) ?? 0)), 0);
        yield snapshot(
            `Recover ${prefix} (cut ${cut[mask]}).`,
            6,
            subsetStates(mask, index.get(order[i] as string)),
            {
                prefix,
                cut: cut[mask] ?? 0,
            },
        );
        step += 1;
    }

    const finalStates = new Map<string, EntityState>(labels.map((label) => [label, "sorted"]));
    yield snapshot(
        `Minimum sum cut is ${dp[full]} for order ${order.join(" -> ")}.`,
        7,
        finalStates,
        {
            bestOrder: order.join(","),
            bestCost: dp[full] ?? 0,
            cutSequence: cutSequence.join(","),
        },
    );
}

const module: AlgorithmModule = {
    id: "minimum-sum-cut",
    name: "Minimum Sum Cut",
    category: "graph",
    complexity: { time: "O(2^n · (n + E))", space: "O(2^n)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "index the vertices and build the adjacency bitmask",
        "compute the cut size δ(S) for every subset S",
        "set f(empty) = 0",
        "for each nonempty subset S in increasing order of size:",
        "  f(S) = δ(S) + min over v in S of f(S without v)",
        "  remember the v that attains the minimum",
        "walk back from the full set to recover the optimal ordering",
        "done: return the ordering and its total sum cut",
    ],
    education: {
        intuition:
            "Think of laying vertices out left to right. Every time the prefix grows, some edges cross from the placed block to the unplaced block, and the sum cut charges you for each crossing at every position. A good ordering keeps the boundary small for a long time, which is why sum cut correlates with small pathwidth and good sparse-matrix orderings. The subset DP tries every possible prefix exactly once.",
        invariants: [
            "f(S) is the minimum total prefix cut over all orderings of exactly the vertices in S.",
            "cut[S] depends only on S, not on the order used to reach it.",
            "choice[S] records a vertex whose removal attains f(S).",
        ],
        correctness:
            "Any ordering of S ends with some vertex v, and its cost is the cost of the ordering of S without v plus δ(S), the cut contributed by the final prefix. Minimizing over v is exactly the recurrence, and induction on |S| shows f(S) is optimal. Following choice from the full set back to the empty set produces an ordering whose summed cuts equal f(full).",
        complexityRationale:
            "There are 2^n subsets. Computing every cut takes O(2^n · E), and the recurrence tries up to n vertices per subset for O(2^n · n). The DP table and choice array each hold 2^n entries, giving O(2^n) space.",
        uses: [
            "Sparse matrix ordering and envelope reduction",
            "VLSI placement and one-dimensional layout",
            "Bounding pathwidth and search numbers of small graphs",
        ],
        references: [
            "Diaz, Petit, and Serna, A Survey of Graph Layout Problems, 2002",
            "Yannakakis, Computing the Minimum Fill-In is NP-Complete, 1981",
            "Garey and Johnson, Computers and Intractability, 1979",
        ],
        workedExample:
            "On a path A-B-C, the cuts are 1 at each of the three prefixes, so the sum cut is 3. Ordering A-C-B instead gives cuts 0, 2, 1 for a total of 3 as well. On a triangle every prefix of size 1 has cut 2 and size 2 has cut 2, so the sum cut is 4 for every ordering, matching the DP's value.",
    },
};

export default module;
