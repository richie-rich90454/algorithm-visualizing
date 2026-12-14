/**
 * conflict-constrained-mst.ts - Minimum Spanning Tree with Conflict Pairs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A conflict pair says that two edges may not both belong to the tree, which
 * happens when edges share a scarce resource, a crew, or a right of way. The
 * feasible set is no longer a matroid, so the greedy cut rule can fail and an
 * exact search is needed. Edges are tried in increasing weight order with a
 * depth-first branch and bound: including the next edge is explored first, the
 * partial weight prunes a branch as soon as it cannot beat the best tree, and a
 * complete acyclic set of V-1 edges is a spanning tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E * E) worst case, much less with the weight bound
 *   Space: O(V + E) for the union-find, the recursion, and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges already in the partial tree are CYAN (path).
 *   - The edge under consideration is YELLOW (comparing).
 *   - An edge that conflicts with the tree is RED (error).
 *   - The best complete tree found so far is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: the bound only discards branches that cannot improve the best.
 *   - Conflicts are checked against the current partial tree, not globally.
 *   - Ties keep the first complete tree found, so the run is deterministic.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface ConflictInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    conflicts?: Array<[number, number]>;
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["B", "C", 2],
    ["C", "D", 3],
    ["D", "E", 4],
    ["A", "C", 5],
    ["B", "D", 6],
    ["A", "E", 7],
];
const DEFAULT_CONFLICTS: Array<[number, number]> = [[0, 2]];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConflictInput | null) ?? {};
    const vertices =
        Array.isArray(task.vertices) && task.vertices.length > 0
            ? task.vertices.map(String)
            : [...DEFAULT_VERTICES];
    const edgeList = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const conflicts = Array.isArray(task.conflicts) ? task.conflicts : DEFAULT_CONFLICTS;
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));

    const nodes = makeGraphNodes(vertices);
    const edges = edgeList.map(([u, v, w], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle" as EntityState,
        directed: false,
    }));

    const order = edgeList
        .map((_, i) => i)
        .sort((a, b) => (edgeList[a]?.[2] ?? 0) - (edgeList[b]?.[2] ?? 0) || a - b);

    const conflictSet = new Set(conflicts.map(([a, b]) => `${Math.min(a, b)}|${Math.max(a, b)}`));
    const conflictOf = (a: number, b: number): boolean =>
        conflictSet.has(`${Math.min(a, b)}|${Math.max(a, b)}`);

    const parent = vertices.map((_, i) => i);
    const rank = new Array<number>(n).fill(0);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) root = parent[root] as number;
        return root;
    };
    const union = (a: number, b: number): (() => void) | null => {
        let ra = find(a);
        let rb = find(b);
        if (ra === rb) return null;
        if ((rank[ra] ?? 0) < (rank[rb] ?? 0)) {
            const tmp = ra;
            ra = rb;
            rb = tmp;
        }
        const oldRank = rank[ra] ?? 0;
        parent[rb] = ra;
        if (rank[ra] === rank[rb]) rank[ra] = oldRank + 1;
        return () => {
            parent[rb] = rb;
            rank[ra] = oldRank;
        };
    };

    let step = 0;
    let bestWeight = Infinity;
    let bestEdges: number[] = [];
    let explored = 0;
    let pruned = 0;
    let complete = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        chosen: number[],
        current = -1,
        conflict = false,
        weight = 0,
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const i of bestEdges) states.set(i, "sorted");
        for (const i of chosen) states.set(i, "path");
        if (current >= 0) states.set(current, conflict ? "error" : "comparing");
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge, i) => ({ ...edge, state: states.get(i) ?? "idle" })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                bestWeight: bestWeight === Infinity ? -1 : bestWeight,
                bestEdges: bestEdges.join(","),
                explored,
                pruned,
                complete,
                currentWeight: weight,
                chosenCount: chosen.length,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Sort ${edgeList.length} edges by weight; conflicts forbid ${conflicts.length} pair(s).`,
        0,
        [],
    );

    const search = function* (
        pos: number,
        chosen: number[],
        weight: number,
    ): Generator<VisualFrame, void, unknown> {
        explored += 1;
        yield snap(
            `Bound check at weight ${weight} against best ${bestWeight === Infinity ? "none" : bestWeight}.`,
            4,
            chosen,
            -1,
            false,
            weight,
        );
        if (weight >= bestWeight) {
            pruned += 1;
            return;
        }
        if (chosen.length === n - 1) {
            complete += 1;
            if (weight < bestWeight) {
                bestWeight = weight;
                bestEdges = [...chosen];
            }
            yield snap(
                `Complete spanning tree of weight ${weight}; best is now ${bestWeight}.`,
                5,
                chosen,
            );
            return;
        }
        if (pos >= order.length) return;

        const current = order[pos] as number;
        const [u, v, w] = edgeList[current] ?? [];
        if (u === undefined || v === undefined) return;
        yield snap(
            `Consider edge ${current}: ${u} to ${v} (weight ${w ?? 0}).`,
            1,
            chosen,
            current,
            false,
            weight,
        );

        const clash = chosen.find((i) => conflictOf(i, current));
        if (clash !== undefined) {
            yield snap(
                `Edge ${current} conflicts with edge ${clash}; the include branch is skipped.`,
                2,
                chosen,
                current,
                true,
                weight,
            );
            yield* search(pos + 1, chosen, weight);
            return;
        }

        const a = index.get(u);
        const b = index.get(v);
        if (a !== undefined && b !== undefined) {
            const undo = union(a, b);
            if (undo) {
                yield snap(
                    `Edge ${current} joins two components; explore it included.`,
                    3,
                    [...chosen, current],
                    current,
                    false,
                    weight + (w ?? 0),
                );
                yield* search(pos + 1, [...chosen, current], weight + (w ?? 0));
                undo();
            }
        }

        yield* search(pos + 1, chosen, weight);
    };

    yield* search(0, [], 0);

    yield snap(
        bestEdges.length > 0
            ? `Done: the minimum conflict-free spanning tree weighs ${bestWeight} with edges ${bestEdges.join(", ")}.`
            : "Done: no conflict-free spanning tree exists.",
        6,
        bestEdges,
        -1,
        false,
        bestWeight === Infinity ? 0 : bestWeight,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Conflicts break the matroid structure that makes Kruskal optimal, so we cannot simply skip a clashing edge. Instead we explore the choices: include the next light edge when it is allowed and joins two components, or leave it out. A running best tree lets us abandon any partial tree whose weight already reaches it, because weights are nonnegative and edges are added in order.",
        invariants: [
            "The chosen edges always form a forest, because an edge is included only when its endpoints are in different components.",
            "The chosen set never contains both edges of a conflict pair.",
            "The best weight only decreases, and every pruned branch has partial weight at least the best weight.",
        ],
        correctness:
            "The search enumerates both outcomes for every edge in weight order: included or excluded, subject to the conflict and acyclicity rules. Every feasible spanning tree appears on exactly one root-to-leaf branch. Pruning is safe because all remaining edges have nonnegative weight, so a partial tree already at least as heavy as the best cannot lead to a lighter complete tree. Hence the minimum over all completed trees is the true optimum.",
        complexityRationale:
            "Without pruning the binary branching over E edges visits O(2^E) nodes, each doing O(E) conflict checks and O(alpha(V)) union-find work, so time is O(2^E * E). The recursion holds O(E) frames and the union-find O(V), and each emitted frame copies V nodes and E edges, giving O(V + E) working space.",
        uses: [
            "Network design when two links cannot share a duct or a license",
            "Scheduling where two jobs cannot run on the same machine",
            "Teaching why greedy algorithms need a matroid and how branch and bound repairs that",
        ],
        references: [
            "Kruskal, On the Shortest Spanning Subtree of a Graph, Proceedings of the AMS (1956)",
            "Papadimitriou and Steiglitz, Combinatorial Optimization: Algorithms and Complexity (1982)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, minimum spanning trees",
        ],
        workedExample:
            "On the sample graph the unconstrained MST is A-B, B-C, C-D, D-E with weight 10. The conflict between A-B (0) and C-D (2) forbids that tree. The best feasible tree is A-B, B-C, D-E, B-D with weight 1 + 2 + 4 + 6 = 13, found by the include-first search after the bound discards heavier branches.",
    },
    id: "conflict-constrained-mst",
    name: "MST with Conflict Pairs",
    category: "mst",
    complexity: { time: "O(2^E * E)", space: "O(V + E)" },
    defaultInput: {
        vertices: DEFAULT_VERTICES,
        edges: DEFAULT_EDGES,
        conflicts: DEFAULT_CONFLICTS,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort the edges by weight and start with an empty tree",
        "take the next edge and consider adding it",
        "if it conflicts with an edge already in the tree, skip it",
        "if its endpoints are in different components, branch with it included",
        "stop exploring when the partial weight cannot beat the best tree",
        "a spanning tree is complete: keep it when its weight is smaller",
        "done: report the minimum-weight conflict-free spanning tree",
    ],
};

export default module;
