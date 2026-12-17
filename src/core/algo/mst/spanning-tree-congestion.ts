/**
 * spanning-tree-congestion.ts - Minimum Spanning Tree Congestion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a connected graph and a set of traffic demands, the congestion of a
 * spanning tree T on an edge e is the total demand whose path in T uses e.
 * Equivalently, removing e splits the vertices into A and B, and the
 * congestion is the demand with one endpoint in each part. The tree's
 * congestion is the largest edge congestion, and the goal is the spanning
 * tree that minimizes it.
 *
 * The problem is hard in general, so this module searches every (n-1)-edge
 * subset exactly. That is a complete exact algorithm for the small graphs it
 * is meant to visualize.
 *
 * Time:  O(C(m, n-1) · n · (n + d)) for d demands
 * Space: O(n + m + d)
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    demands?: Array<[string, string, number]>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["C", "D", 1],
        ["D", "E", 2],
        ["E", "A", 3],
        ["A", "C", 4],
        ["B", "D", 3],
    ];
    const demands: Array<[string, string, number]> = task.demands ?? [
        ["A", "D", 3],
        ["B", "E", 2],
        ["C", "E", 1],
        ["A", "E", 1],
    ];
    const n = vertices.length;
    const m = edgeList.length;

    const nodes = makeGraphNodes(vertices);
    const edges = edgeList.map(([u, v], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(index),
        state: "idle" as EntityState,
        directed: false,
    }));

    /** Root each vertex in a spanning forest of the chosen edge set. */
    const components = (chosen: number[]): Map<string, string> => {
        const parent = new Map<string, string>(vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while ((parent.get(root) ?? root) !== root) {
                root = parent.get(root) ?? root;
            }
            return root;
        };
        for (const index of chosen) {
            const [u, v] = edgeList[index] as [string, string, number];
            parent.set(find(u), find(v));
        }
        const root = new Map<string, string>();
        for (const v of vertices) {
            root.set(v, find(v));
        }
        return root;
    };

    const isTree = (chosen: number[]): boolean => {
        const root = components(chosen);
        const first = root.get(vertices[0] as string);
        return vertices.every((v) => root.get(v) === first);
    };

    /** Congestion of every chosen edge, by splitting on each edge in turn. */
    const congestionOf = (chosen: number[]): Map<number, number> => {
        const result = new Map<number, number>();
        for (const index of chosen) {
            const [cutU] = edgeList[index] as [string, string, number];
            const adjacency = new Map<string, string[]>();
            for (const other of chosen) {
                if (other === index) {
                    continue;
                }
                const [u, v] = edgeList[other] as [string, string, number];
                adjacency.set(u, [...(adjacency.get(u) ?? []), v]);
                adjacency.set(v, [...(adjacency.get(v) ?? []), u]);
            }
            const sideA = new Set<string>([cutU]);
            const queue = [cutU];
            while (queue.length > 0) {
                const current = queue.shift() as string;
                for (const next of adjacency.get(current) ?? []) {
                    if (!sideA.has(next)) {
                        sideA.add(next);
                        queue.push(next);
                    }
                }
            }
            let total = 0;
            for (const [s, t, amount] of demands) {
                if (sideA.has(s) !== sideA.has(t)) {
                    total += amount;
                }
            }
            result.set(index, total);
        }
        return result;
    };

    let best = Infinity;
    let bestTree: number[] = [];
    let step = 0;
    let evaluated = 0;

    const frame = (
        line: number,
        description: string,
        chosen: number[] = [],
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const [index, edge] of edges.entries()) {
            edge.state = chosen.includes(index) ? "sorted" : "idle";
        }
        for (const [index, state] of states) {
            const edge = edges[index];
            if (edge) {
                edge.state = state;
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                best: best === Infinity ? -1 : best,
                bestTree: bestTree.join(","),
                evaluated,
                ...extra,
            },
        };
    };

    yield frame(0, `Graph with ${n} vertices, ${m} edges, and ${demands.length} demand pairs.`);

    const subsets: number[][] = [];
    const choose = (start: number, picked: number[]): void => {
        if (picked.length === n - 1) {
            subsets.push([...picked]);
            return;
        }
        for (let index = start; index < m; index += 1) {
            picked.push(index);
            choose(index + 1, picked);
            picked.pop();
        }
    };
    choose(0, []);

    let discardShown = false;
    for (const subset of subsets) {
        yield frame(1, `Next candidate edge set [${subset.join(", ")}].`);
        if (!isTree(subset)) {
            if (!discardShown) {
                discardShown = true;
                yield frame(
                    5,
                    `[${subset.join(", ")}] is not a spanning tree: discard it (and every later non-tree the same way).`,
                    subset,
                );
            }
            continue;
        }
        evaluated += 1;
        yield frame(2, `[${subset.join(", ")}] is a spanning tree; measure every cut.`);

        const congestion = congestionOf(subset);
        let worst = 0;
        for (const [index, value] of congestion) {
            worst = Math.max(worst, value);
            const [u, v] = edgeList[index] as [string, string, number];
            yield frame(
                3,
                `Remove edge ${u}–${v}: ${value} unit(s) of demand cross the cut.`,
                subset,
                new Map([[index, "comparing"]]),
                { edgeCongestion: value },
            );
        }

        if (worst < best) {
            best = worst;
            bestTree = [...subset];
            yield frame(
                4,
                `Maximum congestion ${worst} beats the previous best; keep this tree.`,
                subset,
                new Map(),
                {
                    improved: true,
                },
            );
        } else {
            yield frame(
                4,
                `Maximum congestion ${worst} does not beat ${best}; keep the old tree.`,
                subset,
                new Map(),
                {
                    improved: false,
                },
            );
        }
    }

    yield frame(
        6,
        best === Infinity
            ? "No spanning tree exists in this graph."
            : `Done: tree [${bestTree.join(", ")}] has the smallest maximum congestion, ${best}.`,
        bestTree,
    );
}

const module: AlgorithmModule = {
    id: "spanning-tree-congestion",
    name: "Minimum Spanning Tree Congestion",
    category: "mst",
    complexity: { time: "O(C(m, n-1) · n · (n + d))", space: "O(n + m + d)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 1],
            ["D", "E", 2],
            ["E", "A", 3],
            ["A", "C", 4],
            ["B", "D", 3],
        ],
        demands: [
            ["A", "D", 3],
            ["B", "E", 2],
            ["C", "E", 1],
            ["A", "E", 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize best ← ∞ and bestTree ← none",
        "for every subset S of n−1 edges:",
        "    if S is a spanning tree:",
        "        for each edge e of S: remove e, split vertices into A and B, congestion(e) ← demand crossing A–B",
        "        maxCongestion ← max over e; if it beats best, keep S",
        "    else discard S",
        "done: report bestTree and its maximum congestion",
    ],
    education: {
        intuition:
            "A spanning tree routes every demand along a unique path. Removing one tree edge separates the graph in two, so the traffic that must use that edge is exactly the demand with endpoints on opposite sides. The worst edge is the bottleneck of the tree, and a good tree spreads heavy demands over several edges.",
        invariants: [
            "For a fixed tree, every demand pair contributes its amount to exactly the edges on its tree path.",
            "The cut congestion computed by removing edge e equals the number of demand paths using e.",
            "The recorded best tree always has the smallest maximum congestion among the trees already examined.",
        ],
        correctness:
            "The search enumerates every set of n−1 edges, so it examines every spanning tree of the graph. For each one the congestion is computed exactly from the cuts, because a demand path uses e exactly when its endpoints lie in different components after e is removed. Keeping the smallest maximum over a complete enumeration therefore returns an optimal tree.",
        complexityRationale:
            "There are C(m, n−1) candidate edge sets. Each tree check is O(n + m), and each of the n−1 cuts does a BFS over the tree plus one scan of the demands, O(n + d). Space holds the vertices, edges, demands, and the current tree.",
        uses: [
            "Designing low-congestion overlay or virtual topologies",
            "Placing links so that peak traffic is minimized",
            "Teaching the difference between total and bottleneck routing cost",
        ],
        references: [
            "Okamura and Seymour, 'Multicommodity flows in planar graphs', Journal of Combinatorial Theory B, 1981",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 23 (spanning trees)",
        ],
        workedExample:
            "For a 4-cycle A–B–C–D–A with unit demands on A–C and B–D, every spanning tree is a path of three edges. The two demands share the middle edge, so the congestion is 2. The path A–B–C–D gives 2 on B–C and 1 on the other edges, and no tree does better on this cycle.",
    },
};

export default module;
