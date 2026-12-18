/**
 * tree-edge-dominating-set.ts - Minimum Edge Dominating Set on a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An edge dominating set is a set of edges D such that every edge outside D
 * shares an endpoint with some edge in D. The minimum such set has the same
 * size as a minimum maximal matching, because a matching is maximal exactly
 * when it dominates every edge. Root the tree and run a three-state DP:
 *
 *   dp0[v] - the edge to the parent is selected (v is matched upward)
 *   dp1[v] - v is matched to one of its children
 *   dp2[v] - v is matched to nothing below, so every child edge must be
 *            dominated from the child side
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - constant work per vertex and edge
 *   Space: O(n) for the three DP tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being processed is YELLOW (comparing).
 *   - Processed vertices are GREEN (sorted).
 *   - Selected matching edges are BLUE (path) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - On a path of n vertices the answer is floor(n / 3) for n >= 1.
 *   - On a star the answer is 1 whenever there is at least one edge.
 *   - Minimum edge domination equals minimum maximal matching.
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

    yield snap(`Root the tree at ${root} and process vertices bottom-up.`, 0, { root });
    yield snap(`Start the post-order DP over all ${ids.length} vertices.`, 1, { root });

    const dp0 = new Map<string, number>();
    const dp1 = new Map<string, number>();
    const dp2 = new Map<string, number>();

    for (const vertex of order) {
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }
        const kids = children.get(vertex) ?? [];

        let base = 0;
        for (const child of kids) {
            base += Math.min(dp1.get(child) ?? INF, dp2.get(child) ?? INF);
        }
        dp0.set(vertex, base);
        yield snap(
            `dp0[${vertex}] = ${base}: the parent edge is selected, so children use min(dp1, dp2).`,
            2,
            { vertex, dp0: base },
        );

        let best = INF;
        for (const child of kids) {
            const delta =
                (dp0.get(child) ?? INF) - Math.min(dp1.get(child) ?? INF, dp2.get(child) ?? INF);
            best = Math.min(best, delta);
        }
        const matchedChild = kids.length > 0 ? 1 + base + best : INF;
        dp1.set(vertex, matchedChild);
        yield snap(
            kids.length > 0
                ? `dp1[${vertex}] = 1 + ${base} + ${best} = ${matchedChild}: match v to one child.`
                : `dp1[${vertex}] is impossible at a leaf.`,
            3,
            { vertex, dp1: matchedChild },
        );

        let allMatched = 0;
        let feasible = true;
        for (const child of kids) {
            const value = dp1.get(child) ?? INF;
            if (value >= INF) {
                feasible = false;
            }
            allMatched += value;
        }
        const unmatched = feasible ? allMatched : INF;
        dp2.set(vertex, unmatched);
        yield snap(
            feasible
                ? `dp2[${vertex}] = ${unmatched}: v stays unmatched and every child is matched below it.`
                : `dp2[${vertex}] is impossible: some child cannot be matched below v.`,
            4,
            { vertex, dp2: unmatched },
        );

        if (node) {
            node.state = "sorted";
        }
    }

    const answer = Math.min(dp1.get(root) ?? INF, dp2.get(root) ?? INF);
    yield snap(`The minimum edge dominating set has size ${answer}.`, 5, { answer });

    const state = new Map<string, number>();
    state.set(root, (dp1.get(root) ?? INF) <= (dp2.get(root) ?? INF) ? 1 : 2);
    const selected = new Set<string>();
    const queue = [root];
    for (let q = 0; q < queue.length; q += 1) {
        const vertex = queue[q] as string;
        const s = state.get(vertex) ?? 2;
        const kids = children.get(vertex) ?? [];
        if (s === 1) {
            let chosen: string | null = null;
            let best = INF;
            for (const child of kids) {
                const delta =
                    (dp0.get(child) ?? INF) -
                    Math.min(dp1.get(child) ?? INF, dp2.get(child) ?? INF);
                if (delta < best) {
                    best = delta;
                    chosen = child;
                }
            }
            for (const child of kids) {
                if (child === chosen) {
                    selected.add(child);
                    state.set(child, 0);
                } else {
                    state.set(child, (dp1.get(child) ?? INF) <= (dp2.get(child) ?? INF) ? 1 : 2);
                }
                queue.push(child);
            }
        } else if (s === 2) {
            for (const child of kids) {
                state.set(child, 1);
                queue.push(child);
            }
        } else {
            for (const child of kids) {
                state.set(child, (dp1.get(child) ?? INF) <= (dp2.get(child) ?? INF) ? 1 : 2);
                queue.push(child);
            }
        }
    }

    for (const edge of edges) {
        const child = edge.targetId.replace(/^node-/, "");
        if (selected.has(child)) {
            edge.state = "path";
        }
    }
    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(`Done: ${answer} edge(s) dominate every edge of the tree.`, 6, {
        answer,
        selected: [...selected],
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A maximal matching is exactly an edge dominating set: if an unmatched edge avoided every matched edge, it could be added, contradicting maximality. So minimize over maximal matchings with a tree DP that remembers whether the parent edge is taken, whether v is matched to a child, or whether v is left unmatched with all child edges handled below.",
        invariants: [
            "dp0[v] applies when the parent edge is selected, so no child edge may also be selected at v.",
            "dp1[v] selects exactly one child edge, which dominates all other child edges.",
            "dp2[v] leaves v unmatched, so every child edge must be dominated by a matching inside the child subtree.",
        ],
        correctness:
            "Every maximal matching falls into exactly one of the three states at each vertex, and the transitions enumerate all legal combinations. Conversely each DP combination describes a valid maximal matching: unmatched edges are dominated either by the parent edge, by the one selected child edge, or by the child's own matching. Taking the minimum at the root therefore returns the smallest maximal matching, which equals the minimum edge dominating set.",
        complexityRationale:
            "Each vertex examines its children a constant number of times, and the reconstruction walks the tree once. The three tables each hold one number per vertex.",
        uses: [
            "Selecting a minimum set of links that covers all links",
            "Monitoring road or network segments with as few sensors as possible",
            "Teaching the equivalence between edge domination and maximal matching",
            "Baseline DP for matching variants on trees",
        ],
        references: [
            "J. A. Bondy and U. S. R. Murty, Graph Theory with Applications, 1976",
            "M. Yannakakis and F. Gavril, Edge dominating sets in graphs, SIAM J. Appl. Math. 38 (1980)",
            "T. H. Cormen et al., Introduction to Algorithms, 4th ed., matching chapters",
        ],
        workedExample:
            "On the path r-a-b-c, matching a-b alone dominates r-a and b-c, so the answer is 1. On a star with any number of leaves, one edge dominates every other edge, so the answer is also 1.",
    },
    id: "tree-edge-dominating-set",
    name: "Tree Edge Dominating Set",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and order vertices bottom-up",
        "for v in post-order:",
        "dp0[v] <- sum of min(dp1[c], dp2[c])",
        "dp1[v] <- 1 + best child chosen for v",
        "dp2[v] <- sum of dp1[c]",
        "answer <- min(dp1[root], dp2[root])",
        "return answer",
    ],
};

export default module;
