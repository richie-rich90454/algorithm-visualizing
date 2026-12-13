/**
 * minimum-variance-spanning-tree.ts - Minimum-Variance Spanning Tree
 *
 * A minimum spanning tree minimizes the sum of edge weights, but sometimes the
 * goal is the most uniform tree instead: minimize the variance of its weights.
 * That objective is quadratic and the problem is NP-hard, so this module solves
 * small instances exactly with depth-first branch and bound over edge choices.
 * The bound combines the smallest possible sum of squared weights with the
 * largest possible mean, which is admissible for positive weights.
 *
 * Time:  O(2^E) worst case, pruned in practice
 * Space: O(V + E)
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: Array<[string, string, number]> } | null) ?? {};
    const vertices: string[] = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["A", "C", 2],
        ["B", "C", 3],
        ["B", "D", 4],
        ["C", "D", 5],
        ["D", "E", 6],
        ["C", "E", 7],
    ];
    const edgeCount = edgeList.length;
    const needed = vertices.length - 1;

    let best = Infinity;
    let bestEdges: number[] = [];
    let pruned = 0;
    let evaluated = 0;
    let step = 0;
    const selected: number[] = [];

    const weight = (index: number): number => edgeList[index]?.[2] ?? 0;

    const connected = (indices: number[]): boolean => {
        if (vertices.length === 0) return true;
        const adjacency = new Map<string, string[]>();
        for (const index of indices) {
            const [a, b] = edgeList[index] ?? [];
            if (!a || !b) continue;
            adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
            adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
        }
        const seen = new Set<string>([vertices[0]!]);
        const stack = [vertices[0]!];
        while (stack.length > 0) {
            const current = stack.pop()!;
            for (const next of adjacency.get(current) ?? []) {
                if (!seen.has(next)) {
                    seen.add(next);
                    stack.push(next);
                }
            }
        }
        return seen.size === vertices.length;
    };

    const stats = (
        indices: number[],
    ): { mean: number; variance: number; sum: number; sumSq: number } => {
        const sum = indices.reduce((total, index) => total + weight(index), 0);
        const sumSq = indices.reduce((total, index) => total + weight(index) ** 2, 0);
        const mean = indices.length > 0 ? sum / indices.length : 0;
        const variance = indices.length > 0 ? sumSq / indices.length - mean * mean : 0;
        return { mean, variance, sum, sumSq };
    };

    const lowerBound = (nextEdge: number): number => {
        const need = needed - selected.length;
        const remaining = edgeList.map((edge, index) => ({ index, w: edge[2] })).slice(nextEdge);
        if (remaining.length < need) return Infinity;
        if (need === 0) return stats(selected).variance;
        const sorted = [...remaining].sort((a, b) => a.w - b.w);
        const current = stats(selected);
        const smallestSq = sorted.slice(0, need).reduce((total, entry) => total + entry.w ** 2, 0);
        const smallestSum = sorted.slice(0, need).reduce((total, entry) => total + entry.w, 0);
        const largestSum = sorted
            .slice(sorted.length - need)
            .reduce((total, entry) => total + entry.w, 0);
        const minSumSq = current.sumSq + smallestSq;
        const minMean = (current.sum + smallestSum) / needed;
        const maxMean = (current.sum + largestSum) / needed;
        const magnitude = Math.max(Math.abs(minMean), Math.abs(maxMean));
        return minSumSq / needed - magnitude * magnitude;
    };

    const makeNodes = (): VisualEntity[] =>
        vertices.map((label, index) => {
            const touched = selected.some(
                (edgeIndex) =>
                    edgeList[edgeIndex]?.[0] === label || edgeList[edgeIndex]?.[1] === label,
            );
            return {
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: index,
                state: (touched ? "highlight" : "unvisited") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label },
            };
        });

    const makeEdges = (active: number): VisualEdge[] =>
        edgeList.map(([a, b, w], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(w),
            state: (index === active
                ? "active"
                : selected.includes(index)
                  ? "sorted"
                  : "idle") as EntityState,
            directed: false,
        }));

    const push = (
        description: string,
        line: number,
        active = -1,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const current = stats(selected);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(),
            edges: makeEdges(active),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                selected: [...selected],
                best: best === Infinity ? -1 : best,
                bestEdges: [...bestEdges],
                variance: current.variance,
                mean: current.mean,
                pruned,
                evaluated,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield push(
        `Minimum-variance spanning tree on ${vertices.length} vertices and ${edgeCount} edges.`,
        0,
    );

    function* recurse(nextEdge: number): Generator<VisualFrame, void, unknown> {
        if (selected.length === needed) {
            evaluated += 1;
            const isConnected = connected(selected);
            const current = stats(selected);
            yield push(
                isConnected
                    ? `Candidate tree ${selected.map((index) => `${edgeList[index]?.[0]}${edgeList[index]?.[1]}`).join(",")}: mean ${current.mean.toFixed(3)}, variance ${current.variance.toFixed(3)}.`
                    : `Candidate ${selected.join(",")} is disconnected; skip.`,
                2,
                -1,
                { connected: isConnected, candidateVariance: current.variance },
            );
            if (isConnected) {
                const improved = current.variance < best - 1e-12;
                if (improved) {
                    best = current.variance;
                    bestEdges = [...selected];
                }
                yield push(
                    improved
                        ? `New best variance ${best.toFixed(3)}.`
                        : `Variance ${current.variance.toFixed(3)} does not beat ${best.toFixed(3)}.`,
                    4,
                    -1,
                    { improved },
                );
            }
            return;
        }
        if (nextEdge >= edgeCount) {
            return;
        }
        const bound = lowerBound(nextEdge);
        if (bound >= best) {
            pruned += 1;
            yield push(
                `Prune at edge ${nextEdge}: bound ${bound.toFixed(3)} ≥ best ${best.toFixed(3)}.`,
                3,
                nextEdge,
                { bound },
            );
            return;
        }
        selected.push(nextEdge);
        yield push(
            `Include edge ${edgeList[nextEdge]?.[0]}–${edgeList[nextEdge]?.[1]} (${weight(nextEdge)}).`,
            1,
            nextEdge,
        );
        yield* recurse(nextEdge + 1);
        selected.pop();
        yield* recurse(nextEdge + 1);
    }

    yield* recurse(0);

    yield push(
        `Done: minimum variance ${best === Infinity ? "none" : best.toFixed(3)} on edges ${bestEdges.map((index) => `${edgeList[index]?.[0]}–${edgeList[index]?.[1]}`).join(", ")}.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "minimum-variance-spanning-tree",
    name: "Minimum-Variance Spanning Tree",
    category: "mst",
    complexity: { time: "O(2^E) worst case", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["A", "C", 2],
            ["B", "C", 3],
            ["B", "D", 4],
            ["C", "D", 5],
            ["D", "E", 6],
            ["C", "E", 7],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best ← ∞; m ← number of vertices − 1",
        "recurse over edges: include or exclude the next edge",
        "at m selected edges: test connectivity and compute mean and variance",
        "prune when the variance lower bound is already ≥ best",
        "if the exact variance is smaller, remember the tree and update best",
        "done: report the spanning tree with minimum weight variance",
    ],
    education: {
        intuition:
            "The average of a tree's weights is fixed once its edges are chosen, so variance penalizes trees whose weights stray from their own mean. Branch and bound explores edge decisions and abandons a partial tree as soon as even the most optimistic completion cannot be more uniform than the best tree already found.",
        invariants: [
            "selected is always a subset of edges with no more than m = V − 1 members.",
            "best is the smallest variance among all complete connected trees examined so far.",
            "The lower bound never exceeds the true variance of any completion of the current node.",
        ],
        correctness:
            "The recursion considers both outcomes for every edge, so every subset of m edges is reached exactly once. A subset is accepted only when a traversal reaches every vertex, which for m edges is exactly a spanning tree. Pruning uses an admissible bound, so no tree with smaller variance is discarded. The incumbent at the end is therefore optimal.",
        complexityRationale:
            "There are 2^E edge decisions in the worst case, each with O(V + E) work for connectivity and statistics. The bound and the incumbent cut many branches on small graphs. The recursion stores one selection and a few scalars, so space is linear.",
        uses: [
            "Designing uniform-capacity communication or distribution trees",
            "Balancing load across links in a spanning infrastructure",
            "Teaching quadratic objectives on matroid bases",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, minimum spanning tree chapter",
            "Papadimitriou and Steiglitz, Combinatorial Optimization: Algorithms and Complexity, 1982",
        ],
        workedExample:
            "On the default graph the best tree is AC(2), BC(3), BD(4), DE(6), with mean 3.75 and variance 2.1875. A balanced-looking rival AB(1), BC(3), CD(5), DE(6) has the same mean but variance 3.6875, which is why the search keeps an incumbent instead of stopping at the first uniform-looking tree.",
    },
};

export default module;
