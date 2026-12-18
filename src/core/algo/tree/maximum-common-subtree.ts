/**
 * maximum-common-subtree.ts – Maximum Common Subtree of Two Rooted Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given two rooted, labeled, unordered trees, find the largest tree that
 * embeds in both while preserving labels and ancestor relations. The embedding
 * may skip children, so it is a topological subtree rather than an induced one.
 *
 * For a pair of nodes (a, b) with equal labels, the best common subtree that
 * maps a to b is one plus the best way to match their children: each matched
 * child pair contributes its own already computed table entry. That child
 * assignment is a maximum-weight bipartite matching, solved here with a subset
 * dynamic program over the smaller child list. Processing both trees in
 * post-order guarantees every child entry is ready before its parent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * m * 2^d * d), d the smaller child count
 *   Space: O(n * m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair under consideration is YELLOW (comparing).
 *   - Matched children are BLUE (visited).
 *   - The pair holding the best value so far is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The result is at most the smaller of the two tree sizes.
 *   - A pair with different labels contributes nothing.
 *   - The table is symmetric when the two trees are swapped.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
    labels: Record<string, string>;
}

interface Task {
    treeA?: TreeSpec;
    treeB?: TreeSpec;
}

const DEFAULT_A: TreeSpec = {
    parentMap: { A2: "A1", A3: "A1", A4: "A2" },
    ids: ["A1", "A2", "A3", "A4"],
    labels: { A1: "S", A2: "N", A3: "V", A4: "N" },
};

const DEFAULT_B: TreeSpec = {
    parentMap: { B2: "B1", B3: "B1", B4: "B2" },
    ids: ["B1", "B2", "B3", "B4"],
    labels: { B1: "S", B2: "N", B3: "P", B4: "N" },
};

const MAX_NODES = 14;
const MAX_FRAMES = 700;

function cleanTree(value: unknown, fallback: TreeSpec): TreeSpec {
    const spec = (value as TreeSpec | null) ?? null;
    if (!spec || !Array.isArray(spec.ids) || spec.ids.length === 0) return fallback;
    const ids = spec.ids.filter((id) => typeof id === "string" && id.length > 0);
    if (ids.length === 0) return fallback;
    const labels: Record<string, string> = {};
    for (const id of ids) {
        const label = spec.labels?.[id];
        labels[id] = typeof label === "string" && label.length > 0 ? label : id;
    }
    const parentMap: Record<string, string | null> = {};
    for (const id of ids) {
        const parent = spec.parentMap?.[id] ?? null;
        parentMap[id] = parent && ids.includes(parent) ? parent : null;
    }
    return { ids, labels, parentMap };
}

function childrenOf(spec: TreeSpec): Map<string, string[]> {
    const children = new Map<string, string[]>(spec.ids.map((id) => [id, []]));
    for (const id of spec.ids) {
        const parent = spec.parentMap[id];
        if (parent) children.get(parent)?.push(id);
    }
    return children;
}

function postorder(spec: TreeSpec, children: Map<string, string[]>): string[] {
    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
        if (seen.has(id)) return;
        seen.add(id);
        for (const child of children.get(id) ?? []) visit(child);
        order.push(id);
    };
    for (const id of spec.ids) if (!spec.parentMap[id]) visit(id);
    for (const id of spec.ids) visit(id);
    return order;
}

interface MatchResult {
    total: number;
    pairs: Array<[string, string]>;
}

function maximumChildMatch(
    left: string[],
    right: string[],
    score: (a: string, b: string) => number,
): MatchResult {
    if (left.length === 0 || right.length === 0) return { total: 0, pairs: [] };
    const swap = left.length > right.length;
    const small = swap ? right : left;
    const big = swap ? left : right;
    const m = small.length;
    const size = 1 << m;
    let table = new Array<number>(size).fill(-Infinity);
    table[0] = 0;
    const choices: Array<Map<number, number>> = [];
    for (const b of big) {
        const next = table.slice();
        const choice = new Map<number, number>();
        for (let mask = 0; mask < size; mask += 1) {
            if (table[mask] < 0) continue;
            for (let i = 0; i < m; i += 1) {
                if ((mask & (1 << i)) !== 0) continue;
                const nextMask = mask | (1 << i);
                const candidate = table[mask] + score(small[i], b);
                if (candidate > next[nextMask]) {
                    next[nextMask] = candidate;
                    choice.set(nextMask, i);
                }
            }
        }
        choices.push(choice);
        table = next;
    }
    let bestMask = 0;
    for (let mask = 0; mask < size; mask += 1) if (table[mask] > table[bestMask]) bestMask = mask;
    const pairs: Array<[string, string]> = [];
    let mask = bestMask;
    for (let bi = big.length - 1; bi >= 0; bi -= 1) {
        const chosen = choices[bi].get(mask);
        if (chosen !== undefined) {
            const smallNode = small[chosen];
            const bigNode = big[bi];
            pairs.push(swap ? [bigNode, smallNode] : [smallNode, bigNode]);
            mask ^= 1 << chosen;
        }
    }
    return { total: table[bestMask], pairs };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const treeA = cleanTree(task.treeA, DEFAULT_A);
    const treeB = cleanTree(task.treeB, DEFAULT_B);
    const childrenA = childrenOf(treeA);
    const childrenB = childrenOf(treeB);
    const orderA = postorder(treeA, childrenA);
    const orderB = postorder(treeB, childrenB);

    const combinedParent = new Map<string, string | null>();
    const combinedIds: string[] = [];
    for (const id of treeA.ids) {
        combinedIds.push(`a:${id}`);
        const parent = treeA.parentMap[id] ?? null;
        combinedParent.set(`a:${id}`, parent ? `a:${parent}` : null);
    }
    for (const id of treeB.ids) {
        combinedIds.push(`b:${id}`);
        const parent = treeB.parentMap[id] ?? null;
        combinedParent.set(`b:${id}`, parent ? `b:${parent}` : null);
    }
    const nodes = makeTreeNodes(combinedParent, combinedIds);
    const edges = makeTreeEdges(combinedParent, combinedIds);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const labels = new Map<string, string>();
    for (const id of treeA.ids) labels.set(`a:${id}`, treeA.labels[id]);
    for (const id of treeB.ids) labels.set(`b:${id}`, treeB.labels[id]);

    const table = new Map<string, number>();
    const key = (a: string, b: string): string => `${a}|${b}`;
    let best = 0;
    let bestPair = "";
    let step = 0;

    const frame = (
        description: string,
        line: number,
        stateOf: Map<string, EntityState>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => {
            const id = String(node.id).replace("node-", "");
            return {
                ...node,
                label: labels.get(id) ?? id,
                metadata: { ...node.metadata, label: labels.get(id) ?? id, treeId: id },
                state: stateOf.get(node.id) ?? "unvisited",
            };
        }),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    const idle = (): Map<string, EntityState> =>
        new Map(combinedIds.map((id) => [`node-${id}`, "unvisited" as EntityState]));

    yield frame(
        `Read tree A (${treeA.ids.length} nodes) and tree B (${treeB.ids.length} nodes).`,
        0,
        idle(),
        { orderA: orderA.map((id) => `a:${id}`), orderB: orderB.map((id) => `b:${id}`) },
    );

    if (treeA.ids.length > MAX_NODES || treeB.ids.length > MAX_NODES) {
        yield frame(
            `Input exceeds ${MAX_NODES} nodes per tree; the exact table is capped.`,
            7,
            idle(),
            { best: 0 },
        );
        return;
    }

    yield frame(
        `Post-order A: [${orderA.join(", ")}]; post-order B: [${orderB.join(", ")}].`,
        1,
        idle(),
        { orderA: orderA.map((id) => `a:${id}`), orderB: orderB.map((id) => `b:${id}`) },
    );

    for (const a of orderA) {
        for (const b of orderB) {
            if (treeA.labels[a] !== treeB.labels[b]) continue;
            const kidsA = childrenA.get(a) ?? [];
            const kidsB = childrenB.get(b) ?? [];
            const score = (x: string, y: string): number =>
                table.get(key(x, y)) ?? table.get(key(y, x)) ?? 0;
            const match = maximumChildMatch(kidsA, kidsB, score);
            const value = 1 + match.total;
            table.set(key(a, b), value);
            const improved = value > best;
            if (improved) {
                best = value;
                bestPair = `${a}:${b}`;
            }
            // The table is always filled; frames stop at the cap so the
            // reported best never depends on the visualization budget.
            if (step >= MAX_FRAMES) continue;

            const states = idle();
            states.set(`node-a:${a}`, "comparing");
            states.set(`node-b:${b}`, "comparing");
            yield frame(`Pair (${a}, ${b}) shares label ${treeA.labels[a]}.`, 2, states, {
                pair: `${a}:${b}`,
                label: treeA.labels[a],
            });

            const matchStates = new Map(states);
            for (const child of [...kidsA, ...kidsB]) {
                matchStates.set(
                    kidsA.includes(child) ? `node-a:${child}` : `node-b:${child}`,
                    "visited",
                );
            }
            yield frame(
                `Match ${kidsA.length} child/children of ${a} against ${kidsB.length} of ${b}.`,
                3,
                matchStates,
                { pair: `${a}:${b}`, childrenA: kidsA, childrenB: kidsB },
            );

            const matchedStates = new Map(states);
            for (const [x, y] of match.pairs) {
                matchedStates.set(`node-a:${x}`, "visited");
                matchedStates.set(`node-b:${y}`, "visited");
            }
            yield frame(
                `Best child assignment scores ${match.total} with pairs [${match.pairs.map(([x, y]) => `${x}-${y}`).join(", ")}].`,
                4,
                matchedStates,
                {
                    pair: `${a}:${b}`,
                    matched: match.pairs.map(([x, y]) => `${x}-${y}`),
                    childScore: match.total,
                },
            );

            const assignStates = new Map(matchedStates);
            assignStates.set(`node-a:${a}`, improved ? "sorted" : "comparing");
            assignStates.set(`node-b:${b}`, improved ? "sorted" : "comparing");
            yield frame(`dp[${a}, ${b}] = 1 + ${match.total} = ${value}.`, 5, assignStates, {
                pair: `${a}:${b}`,
                dp: value,
            });

            if (improved) {
                yield frame(
                    `New best common subtree has ${best} nodes at (${bestPair}).`,
                    6,
                    assignStates,
                    {
                        pair: bestPair,
                        best,
                    },
                );
            }
        }
    }

    const finalStates = idle();
    if (bestPair) {
        const [a, b] = bestPair.split(":");
        finalStates.set(`node-a:${a}`, "sorted");
        finalStates.set(`node-b:${b}`, "sorted");
    }
    yield frame(`Done: the maximum common subtree has ${best} node(s).`, 7, finalStates, { best });
}

const module: AlgorithmModule = {
    id: "maximum-common-subtree",
    name: "Maximum Common Subtree",
    category: "tree",
    complexity: { time: "O(n · m · 2^d · d)", space: "O(n · m)" },
    defaultInput: { treeA: DEFAULT_A, treeB: DEFAULT_B },
    visualType: "tree",
    run,
    pseudocode: [
        "read the two rooted labeled trees",
        "process the nodes of each tree in post-order",
        "for each pair (a, b) with equal labels",
        "match children of a to children of b for maximum total score",
        "the score of a matched child pair is the computed dp value",
        "set dp[a][b] to one plus the matched child score",
        "record the best dp value seen so far",
        "done: the best value is the common subtree size",
    ],
    education: {
        intuition:
            "A common subtree rooted at a and b must map a to b, so their labels must agree. Below them, each child of a can be paired with at most one child of b, and a paired children contribute whatever common subtree they already share. Choosing the best set of pairs is a weighted bipartite matching. Because a child's table entry never depends on its parent, post-order makes every needed entry available before the pair is scored.",
        invariants: [
            "dp[a][b] is the largest common subtree that maps a to b.",
            "A pair with different labels has value 0.",
            "Every matched child pair is distinct on both sides.",
            "The running best is the maximum table entry computed so far.",
        ],
        correctness:
            "Consider an optimal common subtree that maps a to b. Removing a and b leaves a forest whose components are common subtrees rooted at matched child pairs, and those pairs are distinct children. Its size is therefore 1 plus the weight of some bipartite matching, so it is at most 1 plus the maximum matching. Conversely, any matching realizes each pair's optimal subtree independently, and distinct child pairs use disjoint vertices, so 1 plus the matching is achievable. Induction over the post-order proves each entry correct, and taking the maximum over all pairs returns the global optimum.",
        complexityRationale:
            "There are n times m pairs. For one pair the matching DP has 2^d states, where d is the smaller child count, and each state tries at most d children, giving O(2^d d) per pair and O(n m 2^d d) overall. The table stores one number per pair, so it uses O(n m) space.",
        uses: [
            "Comparing parse trees and abstract syntax trees",
            "Structural clustering of XML or JSON documents",
            "Similarity of phylogenetic and dependency trees",
        ],
        references: [
            "Zhang and Shasha, Simple fast algorithms for the editing distance between trees (1989)",
            "Valiente, Algorithms on Trees and Graphs, Chapter 4 (tree matching)",
            "Collins and Duffy, Convolution kernels for natural language (2001)",
        ],
        workedExample:
            "Tree A is S with children N (child N) and V. Tree B is S with children N (child N) and P. The pair (N, N) scores 1, so (S, S) can match their N children for a total of 2 and add itself, giving 3. The V and P children have different labels and contribute nothing, so the maximum common subtree is S-N-N with three nodes.",
    },
};

export default module;
