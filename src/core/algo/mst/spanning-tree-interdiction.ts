/**
 * spanning-tree-interdiction.ts – Edge Interdiction against an MST
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An adversary may delete k edges of a weighted graph to make the minimum
 * spanning tree as expensive as possible. This is the spanning-tree
 * interdiction problem, a max-min bilevel problem that is NP-hard. The exact
 * method here is a branch-and-enumerate search over k-edge removal sets: each
 * complete removal set is scored by running Kruskal on the survivors, and the
 * best score is kept.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(m, k) · m log m) – exponential, exact for small instances
 *   Space: O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Removed edges are RED (swapped).
 *   - Edges of the current MST are CYAN (path).
 *   - The best complete removal set is reported in the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - MST weight is monotone nondecreasing as edges are removed.
 *   - With k = 0 the answer is the plain MST weight.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

/**
 * Kruskal on the graph with a set of edges removed.
 *
 * @param vertices Vertex labels.
 * @param index Label → position.
 * @param edges Weighted edge list.
 * @param removed Indices of removed edges.
 * @returns The MST weight (Infinity if disconnected) and its edge indices.
 */
function mstInfo(
    vertices: string[],
    index: Map<string, number>,
    edges: Array<[string, string, number]>,
    removed: Set<number>,
): { weight: number; chosen: Set<number> } {
    const n = vertices.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (x: number): number => {
        let current = x;
        while (parent[current] !== current) {
            current = parent[current] as number;
        }
        return current;
    };
    const order = edges
        .map((_, i) => i)
        .filter((i) => !removed.has(i))
        .sort((a, b) => (edges[a]?.[2] ?? 0) - (edges[b]?.[2] ?? 0) || a - b);
    let weight = 0;
    let count = 0;
    const chosen = new Set<number>();
    for (const edgeIndex of order) {
        const [u, v, w] = edges[edgeIndex] as [string, string, number];
        const a = find(index.get(u) ?? 0);
        const b = find(index.get(v) ?? 0);
        if (a !== b) {
            parent[a] = b;
            weight += w;
            chosen.add(edgeIndex);
            count += 1;
            if (count === n - 1) {
                break;
            }
        }
    }
    return { weight: count === n - 1 ? weight : Infinity, chosen };
}

/**
 * The Spanning Tree Interdiction generator.
 *
 * @param input `{ vertices, edges, removals }` – undirected weighted graph and
 *        the number of edges the adversary may delete.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            removals?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["C", "D", 3],
        ["A", "D", 4],
        ["A", "C", 5],
        ["B", "D", 6],
    ];
    const removals = Math.max(0, Math.min(task.removals ?? 2, edgeList.length));
    const index = new Map<string, number>(vertices.map((vertex, i) => [vertex, i]));
    const nodes = makeGraphNodes(vertices);

    let step = 0;
    let best = -Infinity;
    let bestRemoved: number[] = [];
    const removed = new Set<number>();

    const makeFrame = (
        line: number,
        description: string,
        info: { weight: number; chosen: Set<number> },
    ): VisualFrame => {
        const edges: VisualEdge[] = edgeList.map(([u, v, weight], i) => ({
            id: `edge-${i}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: String(weight),
            state: removed.has(i) ? "swapped" : info.chosen.has(i) ? "path" : "idle",
            directed: false,
        }));
        const snapshot: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                removed: removed.size,
                mstWeight: info.weight,
                best: best === -Infinity ? "none" : best,
            },
        };
        step += 1;
        return snapshot;
    };

    const initial = mstInfo(vertices, index, edgeList, removed);
    best = initial.weight;
    yield makeFrame(
        0,
        `Baseline MST has weight ${initial.weight}; the adversary may remove ${removals} edge(s).`,
        initial,
    );

    const shownBranch = { remove: false, restore: false, keep: false };
    const recurse = function* (edgeIndex: number): Generator<VisualFrame, void, unknown> {
        const info = mstInfo(vertices, index, edgeList, removed);
        yield makeFrame(
            1,
            `Entering with ${removed.size} removal(s) and ${edgeIndex} edge(s) considered – current MST weight ${info.weight}.`,
            info,
        );

        if (removed.size === removals) {
            if (info.weight > best) {
                best = info.weight;
                bestRemoved = [...removed].sort((a, b) => a - b);
            }
            yield makeFrame(
                2,
                `Complete removal set {${[...removed].sort((a, b) => a - b).join(", ")}} scores ${info.weight}; best is ${best}.`,
                info,
            );
            return;
        }

        if (edgeIndex >= edgeList.length) {
            yield makeFrame(3, "No edges left to consider on this branch.", info);
            return;
        }

        removed.add(edgeIndex);
        if (!shownBranch.remove) {
            shownBranch.remove = true;
            yield makeFrame(
                4,
                `Try removing edge ${edgeIndex}.`,
                mstInfo(vertices, index, edgeList, removed),
            );
        }
        yield* recurse(edgeIndex + 1);
        removed.delete(edgeIndex);
        if (!shownBranch.restore) {
            shownBranch.restore = true;
            yield makeFrame(
                5,
                `Returned from the removal branch; edge ${edgeIndex} is back.`,
                mstInfo(vertices, index, edgeList, removed),
            );
        }

        if (!shownBranch.keep) {
            shownBranch.keep = true;
            yield makeFrame(6, `Try keeping edge ${edgeIndex}.`, info);
        }
        yield* recurse(edgeIndex + 1);
    };

    yield* recurse(0);

    const finalInfo = mstInfo(vertices, index, edgeList, new Set(bestRemoved));
    for (const edgeIndex of bestRemoved) {
        removed.add(edgeIndex);
    }
    yield makeFrame(
        7,
        `Done – removing edges {${bestRemoved.join(", ")}} raises the MST weight to ${best}.`,
        finalInfo,
    );
    for (const edgeIndex of bestRemoved) {
        removed.delete(edgeIndex);
    }
}

/** The Spanning Tree Interdiction module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The adversary wants to delete edges that the MST needs. Since deleting edges can only increase the MST weight, the search tries every removal set of the allowed size, scores each with Kruskal, and keeps the most damaging one.",
        invariants: [
            "Every explored removal set has at most k edges.",
            "The recorded best is the maximum MST weight over all complete removal sets seen so far.",
            "MST weight never decreases when more edges are removed.",
        ],
        correctness:
            "The recursion enumerates every subset of at most k edges exactly once: at each edge it branches into remove or keep, and it stops the remove branch at size k. Every complete set of k removals is therefore scored, and the maximum over them is exactly the interdiction optimum for this k.",
        complexityRationale:
            "There are C(m, k) complete removal sets, and scoring one runs Kruskal in O(m log m), so the worst case is O(C(m, k) · m log m). The removal set, union-find array, and graph entities use O(n + m) space.",
        uses: [
            "Assessing how fragile a network design is against edge failures",
            "Red-team analysis of communication and power grids",
            "Budget allocation for protecting the most critical links",
        ],
        references: [
            'Lin and Cherng, "The Most Vital Edges in a Minimal Spanning Tree", 1992',
            'Frederickson and Solis-Oba, "Increasing the Weight of Minimum Spanning Trees", SODA 1996',
        ],
        workedExample:
            "On the default graph the MST is A–B (1), B–C (2), C–D (3) with weight 6. Removing A–B and C–D leaves A–D (4), A–C (5), B–C (2), B–D (6), whose MST is 2 + 4 + 5 = 11 – the best the adversary can do with two deletions.",
    },
    id: "spanning-tree-interdiction",
    name: "Spanning Tree Interdiction",
    category: "mst",
    complexity: { time: "O(C(m, k) · m log m)", space: "O(n + m)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["A", "D", 4],
            ["A", "C", 5],
            ["B", "D", 6],
        ],
        removals: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best ← MST weight with no removals",
        "recurse(i): lowerBound ← MST weight without removed edges",
        "if |removed| = k: best ← max(best, lowerBound); return",
        "if i = m: no edges left, return",
        "remove edge i and recurse on i + 1",
        "restore edge i after the removal branch",
        "recurse on i + 1 keeping edge i",
        "done: best is the maximum MST weight after k removals",
    ],
};

export default module;
