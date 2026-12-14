/**
 * edge-ranking-spanning-tree.ts – Minimum Edge Ranking Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An edge ranking labels the edges of a graph with positive integers so that
 * two edges with the same label are always separated by an edge with a larger
 * label on the path between them. The ranking number is the largest label.
 * This module finds the spanning tree of a small graph with the smallest
 * ranking number.
 *
 * The key fact for trees: the largest label occurs on exactly one edge.
 * Removing that edge splits the tree into two independent parts, and the
 * ranking number is one plus the larger ranking number of the two parts.
 * Trying every edge as the split gives an exact recurrence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(E, V-1) · V^2) – enumerate spanning trees, rank each one
 *   Space: O(V + E) per tree plus the memoized subproblems
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The best tree so far is GREEN (sorted).
 *   - The candidate tree is CYAN (path).
 *   - The chosen split edge is YELLOW (comparing).
 *   - The two parts it creates are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A star with k edges needs k distinct labels.
 *   - A path with k edges needs ceil(log2(k+1)) labels.
 *   - The ranking is a graph-searching parameter related to tree-depth.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualFrame,
} from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

class UnionFind {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (!this.parent.has(x)) {
            this.parent.set(x, x);
        }
        let root = x;
        while ((this.parent.get(root) as string) !== root) {
            root = this.parent.get(root) as string;
        }
        while ((this.parent.get(x) as string) !== root) {
            const next = this.parent.get(x) as string;
            this.parent.set(x, root);
            x = next;
        }
        return root;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) {
            return false;
        }
        this.parent.set(ra, rb);
        return true;
    }
}

function compareTrees(a: number[], b: number[]): number {
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        const diff = (a[i] as number) - (b[i] as number);
        if (diff !== 0) {
            return diff;
        }
    }
    return a.length - b.length;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["C", "D", 3],
        ["D", "A", 4],
        ["A", "C", 5],
    ];

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    let step = 0;
    let bestTree: number[] = [];
    let bestRank = Infinity;
    let bestWeight = Infinity;

    /** Edges of the two components of a tree after deleting `removed`. */
    const split = (edgeSet: number[], removed: number): [number[], number[]] => {
        const adjacency = new Map<string, Array<[string, number]>>();
        const add = (u: string, v: string, index: number): void => {
            adjacency.set(u, [...(adjacency.get(u) ?? []), [v, index]]);
            adjacency.set(v, [...(adjacency.get(v) ?? []), [u, index]]);
        };
        for (const index of edgeSet) {
            if (index === removed) {
                continue;
            }
            const edge = edgeList[index];
            if (edge) {
                add(edge[0], edge[1], index);
            }
        }
        const [startU, startV] = edgeList[removed] ?? ["", ""];
        const side = new Set<string>([startU]);
        const queue = [startU];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const [v] of adjacency.get(u) ?? []) {
                if (!side.has(v)) {
                    side.add(v);
                    queue.push(v);
                }
            }
        }
        const first: number[] = [];
        const second: number[] = [];
        for (const index of edgeSet) {
            if (index === removed) {
                continue;
            }
            const edge = edgeList[index];
            if (!edge) {
                continue;
            }
            if (side.has(edge[0]) && side.has(edge[1])) {
                first.push(index);
            } else {
                second.push(index);
            }
        }
        // Keep the endpoint names referenced for readability of the split.
        void startV;
        return [first, second];
    };

    const keyOf = (edgeSet: number[]): string => [...edgeSet].sort((a, b) => a - b).join(",");
    const memo = new Map<string, { rank: number; root: number }>();

    const rankOf = (edgeSet: number[]): { rank: number; root: number } => {
        const key = keyOf(edgeSet);
        const cached = memo.get(key);
        if (cached) {
            return cached;
        }
        if (edgeSet.length <= 1) {
            const result = { rank: edgeSet.length, root: edgeSet[0] ?? -1 };
            memo.set(key, result);
            return result;
        }
        let best = { rank: Infinity, root: -1 };
        for (const index of edgeSet) {
            const [first, second] = split(edgeSet, index);
            const value = 1 + Math.max(rankOf(first).rank, rankOf(second).rank);
            if (value < best.rank || (value === best.rank && index < best.root)) {
                best = { rank: value, root: index };
            }
        }
        memo.set(key, best);
        return best;
    };

    const labelsOf = (edgeSet: number[]): Map<number, number> => {
        const labels = new Map<number, number>();
        const visit = (current: number[]): void => {
            if (current.length === 0) {
                return;
            }
            const info = rankOf(current);
            if (info.root >= 0) {
                labels.set(info.root, info.rank);
            }
            if (current.length > 1) {
                const [first, second] = split(current, info.root);
                visit(first);
                visit(second);
            }
        };
        visit(edgeSet);
        return labels;
    };

    const weightOf = (tree: number[]): number =>
        tree.reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);

    const frame = (
        line: number,
        description: string,
        candidate: number[],
        rank: number,
        weight: number,
        extra: Record<string, MetaValue> = {},
        edgeStates: Map<number, EntityState> = new Map(),
    ): VisualFrame => {
        const bestSet = new Set(bestTree);
        const candidateSet = new Set(candidate);
        const visibleEdges = edges.map((edge, index) => {
            let state: EntityState = "idle";
            if (bestSet.has(index)) {
                state = "sorted";
            }
            if (candidateSet.has(index)) {
                state = "path";
            }
            if (edgeStates.has(index)) {
                state = edgeStates.get(index) as EntityState;
            }
            return { ...edge, state };
        });
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: visibleEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                rank: Number.isFinite(rank) ? rank : -1,
                weight,
                candidate: candidate.join(","),
                bestRank: Number.isFinite(bestRank) ? bestRank : -1,
                bestWeight: Number.isFinite(bestWeight) ? bestWeight : -1,
                bestTree: bestTree.join(","),
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Graph with ${vertices.length} vertices and ${edgeList.length} edges; enumerate spanning trees.`,
        [],
        -1,
        0,
    );

    const trees: number[][] = [];
    const chosen: number[] = [];
    const need = vertices.length - 1;
    const search = (start: number): void => {
        if (chosen.length === need) {
            const uf = new UnionFind();
            for (const index of chosen) {
                const edge = edgeList[index];
                if (!edge) {
                    return;
                }
                uf.union(edge[0], edge[1]);
            }
            const root = uf.find(vertices[0] as string);
            if (vertices.every((vertex) => uf.find(vertex) === root)) {
                trees.push([...chosen]);
            }
            return;
        }
        for (let index = start; index < edgeList.length; index += 1) {
            chosen.push(index);
            search(index + 1);
            chosen.pop();
        }
    };
    search(0);

    for (const tree of trees) {
        yield frame(1, `Candidate spanning tree ${tree.join(",")}.`, tree, -1, weightOf(tree));

        const info = rankOf(tree);
        const [first, second] = split(tree, info.root);
        const firstRank = rankOf(first).rank;
        const secondRank = rankOf(second).rank;
        yield frame(
            2,
            `Split at edge ${info.root}: parts rank ${firstRank} and ${secondRank}; take the larger.`,
            tree,
            info.rank,
            weightOf(tree),
            { split: info.root, firstRank, secondRank },
            new Map<number, EntityState>([
                [info.root, "comparing"],
                ...first.map((index) => [index, "active"] as [number, EntityState]),
                ...second.map((index) => [index, "visited"] as [number, EntityState]),
            ]),
        );

        const weight = weightOf(tree);
        yield frame(
            3,
            `Tree ${tree.join(",")} has edge ranking ${info.rank}.`,
            tree,
            info.rank,
            weight,
            { rank: info.rank },
        );

        const betterRank = info.rank < bestRank;
        const tieRank = info.rank === bestRank;
        const betterWeight = weight < bestWeight;
        const tieWeight = weight === bestWeight;
        const betterOrder = compareTrees(tree, bestTree) < 0;

        yield frame(
            4,
            `Compare ranking ${info.rank} and weight ${weight} with best ${Number.isFinite(bestRank) ? bestRank : "none"}.`,
            tree,
            info.rank,
            weight,
            { betterRank },
        );

        if (tieRank) {
            yield frame(
                5,
                `Equal ranking ${info.rank}; tie-break weight ${weight} against ${bestWeight}.`,
                tree,
                info.rank,
                weight,
                { tie: true },
            );
        }

        if (betterRank || (tieRank && (betterWeight || (tieWeight && betterOrder)))) {
            bestTree = [...tree];
            bestRank = info.rank;
            bestWeight = weight;
            yield frame(
                6,
                `New best tree ${tree.join(",")}: ranking ${info.rank}, weight ${weight}.`,
                tree,
                info.rank,
                weight,
                { improved: true },
                new Map(tree.map((index) => [index, "comparing" as EntityState])),
            );
        }
    }

    const labels = labelsOf(bestTree);
    const visibleEdges = edges.map((edge, index) => {
        const label = labels.get(index);
        return {
            ...edge,
            label: label === undefined ? edge.label : `${edge.label}:r${label}`,
            state: (label === undefined ? "idle" : "sorted") as EntityState,
        };
    });
    yield {
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: visibleEdges,
        description: `Done: best tree ${bestTree.join(",")} has edge ranking ${bestRank} with labels ${[
            ...labels.entries(),
        ]
            .sort((a, b) => a[0] - b[0])
            .map(([index, label]) => `e${index}=${label}`)
            .join(", ")}.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            rank: bestRank,
            weight: bestWeight,
            bestTree: bestTree.join(","),
            labels: [...labels.entries()]
                .sort((a, b) => a[0] - b[0])
                .map(([index, label]) => `${index}:${label}`)
                .join(","),
        },
    };
}

const module: AlgorithmModule = {
    id: "edge-ranking-spanning-tree",
    name: "Minimum Edge Ranking Spanning Tree",
    category: "mst",
    complexity: { time: "O(C(E, V-1)·V^2)", space: "O(V+E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["D", "A", 4],
            ["A", "C", 5],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "enumerate every spanning tree of the graph",
        "for a tree, remove one edge to split it into two parts",
        "rank each part recursively and take the larger rank",
        "the tree's ranking is one plus the minimum over all splits",
        "compare the ranking and weight with the best tree found",
        "on a tie, compare edge order to keep the choice deterministic",
        "remember the tree when it improves the ordering",
        "done: report the best tree and its edge labels",
    ],
    education: {
        intuition:
            "An edge ranking is a way to schedule parallel work on the edges of a graph: equal labels may run together only if a larger label separates them. On a tree the largest label can appear only once, because two largest edges would have no bigger edge between them. That single edge splits the tree into two independent pieces, which is the whole recurrence.",
        invariants: [
            "Every recursive subproblem is a connected subtree of the candidate tree.",
            "The root edge label is strictly larger than every label in either part.",
            "The memoized rank is the minimum possible largest label for that subtree.",
        ],
        correctness:
            "For a tree T with at least two edges, let e carry the maximum label. Any other edge with that label would have a path to e containing no larger label, so e is unique. Removing e leaves two components whose rankings are independent and strictly smaller. Conversely, rankings of the components plus e with a larger label form a ranking of T. Hence rank(T) = 1 + min over e of max(rank(T1), rank(T2)), which is exactly the recurrence used.",
        complexityRationale:
            "The graph has C(E, V-1) edge subsets to test for connectivity. For one tree, each subproblem is a subset of its V-1 edges; memoization keeps at most 2^(V-1) subproblems and each split costs O(V). The stored tree and current frames are O(V+E).",
        uses: [
            "Scheduling parallel tasks on the edges of a tree network",
            "VLSI layout and graph searching parameters",
            "Teaching recursive decompositions of trees",
        ],
        references: [
            "Iyer, Ratliff, and Vijayan, On an edge ranking problem of trees and graphs, Discrete Applied Mathematics 30, 1991",
            "de la Torre and Greenlaw, Optimal edge ranking of trees in polynomial time, Algorithmica, 1995",
        ],
        workedExample:
            "A star with three edges needs ranks 1, 2, 3 because every pair of edges meets at the center. A path with three edges needs only two ranks, for example 1, 2, 1: the two 1s are separated by the 2. The recurrence picks the middle edge as the unique maximum and ranks each side with 1.",
    },
};

export default module;
