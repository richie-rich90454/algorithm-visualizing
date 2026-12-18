/**
 * tree-minimum-bisection.ts - Minimum Bisection of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bisection splits the vertices into two equal halves and counts the edges
 * with endpoints in different halves. Minimizing that cut on a tree is a
 * classic subtree knapsack. Root the tree and let
 *
 *   dp0[v][j] - minimum cut edges inside T_v with j vertices on side 0 and v
 *               itself on side 0,
 *   dp1[v][j] - the same with v on side 1.
 *
 * When a child c is merged, the edge (v, c) is cut exactly when c sits on the
 * other side from v, so its cost is added only in that case.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) - each child merge is a knapsack over subtree sizes
 *   Space: O(n^2) for the two DP tables of every vertex
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being merged is YELLOW (comparing).
 *   - The child being attached is BLUE (active).
 *   - Finished vertices are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path with an even number of vertices has minimum bisection 1.
 *   - A star with an even number of vertices has minimum bisection n / 2.
 *   - The answer is always at most the size of any balanced edge separator.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

const INF = 1_000_000;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { parentMap?: Record<string, string | null>; ids?: string[] } | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    let root = ids[0] ?? "";
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent === null) {
            root = id;
        } else {
            children.get(parent)?.push(id);
        }
    }
    const order: string[] = [];
    const stack: string[] = [root];
    const seen = new Set<string>();
    while (stack.length > 0) {
        const current = stack.pop() as string;
        if (seen.has(current)) continue;
        seen.add(current);
        order.push(current);
        for (const child of children.get(current) ?? []) {
            stack.push(child);
        }
    }
    order.reverse();

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    const half = Math.floor(ids.length / 2);
    yield snap(`Root the tree at ${root}; a bisection needs ${half} vertices per side.`, 0, {
        root,
        half,
    });

    const size = new Map<string, number>();
    const dp0 = new Map<string, number[]>();
    const dp1 = new Map<string, number[]>();

    for (const vertex of order) {
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }
        const kids = children.get(vertex) ?? [];
        let span = 1;
        let cur0 = [INF, 0];
        let cur1 = [0];
        dp0.set(vertex, cur0);
        dp1.set(vertex, cur1);
        yield snap(`Initialize ${vertex}: side 0 costs 0 at j = 1, side 1 costs 0 at j = 0.`, 1, {
            vertex,
        });

        for (const child of kids) {
            const childNode = nodeById.get(`node-${child}`);
            if (childNode) {
                childNode.state = "active";
            }
            const childSize = size.get(child) ?? 1;
            const c0 = dp0.get(child) ?? [];
            const c1 = dp1.get(child) ?? [];
            yield snap(`Merge child ${child} (subtree size ${childSize}) into ${vertex}.`, 2, {
                vertex,
                child,
            });

            const next0 = new Array<number>(span + childSize + 1).fill(INF);
            const next1 = new Array<number>(span + childSize + 1).fill(INF);
            for (let j = 0; j <= span; j += 1) {
                if (cur0[j] < INF) {
                    for (let jc = 0; jc <= childSize; jc += 1) {
                        if (c0[jc] < INF) {
                            next0[j + jc] = Math.min(next0[j + jc]!, cur0[j]! + c0[jc]!);
                        }
                        if (c1[jc] < INF) {
                            next0[j + jc] = Math.min(next0[j + jc]!, cur0[j]! + c1[jc]! + 1);
                        }
                    }
                }
                if (cur1[j] < INF) {
                    for (let jc = 0; jc <= childSize; jc += 1) {
                        if (c1[jc] < INF) {
                            next1[j + jc] = Math.min(next1[j + jc]!, cur1[j]! + c1[jc]!);
                        }
                        if (c0[jc] < INF) {
                            next1[j + jc] = Math.min(next1[j + jc]!, cur1[j]! + c0[jc]! + 1);
                        }
                    }
                }
            }
            cur0 = next0;
            cur1 = next1;
            span += childSize;
            dp0.set(vertex, cur0);
            dp1.set(vertex, cur1);
            yield snap(
                `v on side 0: dp0[${vertex}] = ${cur0.map((x) => (x < INF ? x : "INF")).join(", ")}.`,
                3,
                {
                    vertex,
                    child,
                    dp0: cur0.filter((x) => x < INF),
                },
            );
            yield snap(
                `v on side 1: dp1[${vertex}] = ${cur1.map((x) => (x < INF ? x : "INF")).join(", ")}.`,
                4,
                {
                    vertex,
                    child,
                    dp1: cur1.filter((x) => x < INF),
                },
            );
        }

        size.set(vertex, span);
        if (node) {
            node.state = "sorted";
        }
    }

    const answer = Math.min(dp0.get(root)?.[half] ?? INF, dp1.get(root)?.[half] ?? INF);
    yield snap(`Best balanced split: ${answer === INF ? "none" : answer} cut edge(s).`, 5, {
        cut: answer,
        half,
    });

    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(`Done: the minimum bisection cuts ${answer} edge(s).`, 6, {
        cut: answer,
        half,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Decide for every vertex which side of the bisection it belongs to. On a tree, the cost of an edge depends only on its two endpoints, so a subtree can be summarized by how many of its vertices are on side 0 and which side its root uses. Children are merged like items in a knapsack.",
        invariants: [
            "dp0[v][j] counts only edges fully inside T_v and always assigns v to side 0.",
            "dp1[v][j] does the same with v on side 1.",
            "After merging a child, j ranges over the combined subtree size.",
        ],
        correctness:
            "Every bisection restricts to a valid state of each subtree, and the knapsack merge considers both sides of the connecting edge, adding exactly one when they differ. By induction each table entry is the minimum over all assignments of its subtree with the stated root side and count. At the root, j = n / 2 enforces the equal split, so the minimum of the two root states is the optimum.",
        complexityRationale:
            "Merging a child of size s into a partial subtree of size t costs O(s*t). Summed over the tree this is bounded by O(n^2), and each vertex stores an array of length at most n.",
        uses: [
            "Balanced partitioning of hierarchical data",
            "Circuit or network partitioning with equal block sizes",
            "Teaching knapsack merges on trees",
            "Baseline for tree separator heuristics",
        ],
        references: [
            "M. R. Garey, D. S. Johnson, and L. Stockmeyer, Some simplified NP-complete problems, 1976",
            "R. M. MacGregor, On partitioning a graph, 1978",
            "T. H. Cormen et al., Introduction to Algorithms, 4th ed., dynamic programming",
        ],
        workedExample:
            "On the path A-B-C-D a bisection can put A, B on one side and C, D on the other, cutting only B-C, so the answer is 1. On a star with center c and three leaves, any two-two split cuts two edges, matching n / 2.",
    },
    id: "tree-minimum-bisection",
    name: "Tree Minimum Bisection",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and note the target half size",
        "for v in post-order, initialize dp0[v] and dp1[v]",
        "for each child c of v:",
        "merge dp0[v][j + jc] <- min(..., dp0[c][jc] or dp1[c][jc] + 1)",
        "merge dp1[v][j + jc] <- min(..., dp1[c][jc] or dp0[c][jc] + 1)",
        "answer <- min(dp0[root][half], dp1[root][half])",
        "return the minimum cut size",
    ],
};

export default module;
