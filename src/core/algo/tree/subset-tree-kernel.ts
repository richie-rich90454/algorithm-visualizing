/**
 * subset-tree-kernel.ts – Collins and Duffy subset tree kernel.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The subset tree kernel measures similarity between two labeled trees by
 * counting the subset trees they share. A subset tree keeps a node and any
 * subset of its descendants, preserving ancestor relationships and child
 * order. For a pair of nodes with equal labels, a small dynamic program over
 * their child lists counts the ways to match child subsets, multiplying the
 * already computed kernel values of matched children.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 m^2) worst case for trees of size n and m
 *   Space: O(n m) for the kernel table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair of nodes being compared is YELLOW (comparing).
 *   - Node pairs already scored are BLUE (visited).
 *   - The root pair that gives the total kernel is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - K(a, b) is zero when the labels differ.
 *   - Every node matches itself, so K(a, b) is at least one for equal labels.
 *   - The kernel is symmetric in its two trees.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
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

/**
 * The Subset Tree Kernel generator.
 *
 * @param input `{ treeA, treeB }` – two labeled trees.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const treeA = task.treeA ?? DEFAULT_A;
    const treeB = task.treeB ?? DEFAULT_B;

    const childrenA = new Map<string, string[]>(treeA.ids.map((id) => [id, []]));
    const childrenB = new Map<string, string[]>(treeB.ids.map((id) => [id, []]));
    for (const id of treeA.ids) {
        const parent = treeA.parentMap[id] ?? null;
        if (parent) {
            childrenA.get(parent)?.push(id);
        }
    }
    for (const id of treeB.ids) {
        const parent = treeB.parentMap[id] ?? null;
        if (parent) {
            childrenB.get(parent)?.push(id);
        }
    }

    const postorder = (
        ids: string[],
        parentMap: Record<string, string | null>,
        children: Map<string, string[]>,
    ): string[] => {
        const roots = ids.filter((id) => !parentMap[id]);
        const order: string[] = [];
        const seen = new Set<string>();
        const visit = (node: string): void => {
            if (seen.has(node)) {
                return;
            }
            seen.add(node);
            for (const child of children.get(node) ?? []) {
                visit(child);
            }
            order.push(node);
        };
        for (const root of roots) {
            visit(root);
        }
        return order;
    };
    const orderA = postorder(treeA.ids, treeA.parentMap, childrenA);
    const orderB = postorder(treeB.ids, treeB.parentMap, childrenB);
    const rootA = orderA[orderA.length - 1] as string;
    const rootB = orderB[orderB.length - 1] as string;

    const combinedIds = [...treeA.ids.map((id) => `a:${id}`), ...treeB.ids.map((id) => `b:${id}`)];
    const combinedParent = new Map<string, string | null>();
    for (const id of treeA.ids) {
        const parent = treeA.parentMap[id] ?? null;
        combinedParent.set(`a:${id}`, parent ? `a:${parent}` : null);
    }
    for (const id of treeB.ids) {
        const parent = treeB.parentMap[id] ?? null;
        combinedParent.set(`b:${id}`, parent ? `b:${parent}` : null);
    }
    const nodes = makeTreeNodes(combinedParent, combinedIds);
    const edges = makeTreeEdges(combinedParent, combinedIds);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const frame = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
        step += 1;
        return result;
    };

    yield frame(
        `Read tree A with ${treeA.ids.length} nodes and tree B with ${treeB.ids.length} nodes.`,
        0,
        { orderA, orderB },
    );

    const kernel = new Map<string, number>();
    for (const a of orderA) {
        for (const b of orderB) {
            const entityA = byId.get(`node-a:${a}`);
            const entityB = byId.get(`node-b:${b}`);
            if (entityA) {
                entityA.state = "comparing";
            }
            if (entityB) {
                entityB.state = "comparing";
            }
            yield frame(`Visit pair (${a}, ${b}) in post-order.`, 1, { pair: `${a}:${b}` });

            if ((treeA.labels[a] ?? a) !== (treeB.labels[b] ?? b)) {
                kernel.set(`${a}|${b}`, 0);
                if (entityA) {
                    entityA.state = "visited";
                }
                if (entityB) {
                    entityB.state = "visited";
                }
                yield frame(
                    `Labels ${treeA.labels[a] ?? a} and ${treeB.labels[b] ?? b} differ, so the pair scores zero.`,
                    2,
                    {
                        pair: `${a}:${b}`,
                        kernel: 0,
                    },
                );
                continue;
            }

            const ca = childrenA.get(a) ?? [];
            const cb = childrenB.get(b) ?? [];
            const table: number[][] = Array.from({ length: ca.length + 1 }, () =>
                Array.from({ length: cb.length + 1 }, () => 1),
            );
            yield frame(
                `Initialize the ${ca.length + 1} by ${cb.length + 1} child-pair table with empty matches.`,
                3,
                {
                    pair: `${a}:${b}`,
                },
            );

            for (let i = 1; i <= ca.length; i += 1) {
                for (let j = 1; j <= cb.length; j += 1) {
                    const childA = ca[i - 1] as string;
                    const childB = cb[j - 1] as string;
                    const match = kernel.get(`${childA}|${childB}`) ?? 0;
                    table[i]![j] =
                        (table[i - 1]![j] as number) +
                        (table[i]![j - 1] as number) -
                        (table[i - 1]![j - 1] as number) +
                        (table[i - 1]![j - 1] as number) * match;
                    yield frame(
                        `Cell (${i}, ${j}): keep skipping ${childA} or ${childB} without double counting.`,
                        4,
                        { pair: `${a}:${b}`, cell: `${i},${j}`, value: table[i]![j] },
                    );
                    if (match > 0) {
                        yield frame(
                            `Matching ${childA} with ${childB} multiplies ${table[i - 1]![j - 1]} by ${match}.`,
                            5,
                            {
                                pair: `${a}:${b}`,
                                matched: `${childA}:${childB}`,
                                product: (table[i - 1]![j - 1] as number) * match,
                            },
                        );
                    }
                }
            }
            kernel.set(`${a}|${b}`, table[ca.length]![cb.length] as number);
            if (entityA) {
                entityA.state = "visited";
            }
            if (entityB) {
                entityB.state = "visited";
            }
        }
    }

    const total = kernel.get(`${rootA}|${rootB}`) ?? 0;
    for (const node of nodes) {
        node.state = "visited";
    }
    const rootEntityA = byId.get(`node-a:${rootA}`);
    const rootEntityB = byId.get(`node-b:${rootB}`);
    if (rootEntityA) {
        rootEntityA.state = "sorted";
    }
    if (rootEntityB) {
        rootEntityB.state = "sorted";
    }
    yield frame(`Subset tree kernel between the two roots is ${total}.`, 6, {
        kernel: total,
        pairs: kernel.size,
    });
}

/** The Subset Tree Kernel module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two trees are similar if they share many small substructures. A subset tree keeps a node together with any subset of its descendants, so the kernel counts every subset tree that appears in both trees, weighting an exact match by one. A dynamic program over pairs of nodes and pairs of child lists adds up all the ways a matched child can extend a partial match.",
        invariants: [
            "A pair with different labels contributes nothing.",
            "Every equal-label node pair contributes at least the single-node tree.",
            "The child table counts matchings of equal-size child subsets in order.",
        ],
        correctness:
            "The child table D[i][j] counts common subset forests using the first i children of one node and the first j children of the other. Each entry is the sum of three disjoint cases, dropping child i, dropping child j, or matching them, with the overlap of the first two cases subtracted; matching child i with child j contributes K(child i, child j) times the table before both. By induction on post-order every K value is correct for its subtree pair, so the entry at the root pair counts exactly the common subset trees.",
        complexityRationale:
            "There are n times m node pairs. For a pair with d1 and d2 children the table fills d1 times d2 cells in constant time each, and summing d1 d2 over all pairs is bounded by n^2 m^2 in the worst case. The kernel table stores n m values.",
        uses: [
            "Semantic similarity of parse trees in NLP",
            "Classifying tree-structured data with support vector machines",
            "Measuring code or molecule similarity as tree structure",
        ],
        references: [
            "Collins and Duffy, Convolution Kernels for Natural Language, NIPS 2001",
            "Vishwanathan and Smola, Fast Kernels for String and Tree Matching, NIPS 2002",
        ],
        workedExample:
            "For A = S(N(N), V) and B = S(N(N), P), the shared subset trees are S, S(N), and S(N(N)), so the kernel is 3. The root table starts at one everywhere, and matching the two N subtrees (kernel 2) raises the root entry to 3, while the V and P children never match.",
    },
    id: "subset-tree-kernel",
    name: "Subset Tree Kernel",
    category: "tree",
    complexity: { time: "O(n^2 m^2)", space: "O(n m)" },
    defaultInput: { treeA: DEFAULT_A, treeB: DEFAULT_B },
    visualType: "tree",
    run,
    pseudocode: [
        "read both labeled trees and their children",
        "visit node pairs in post-order of both trees",
        "skip a pair whose labels differ",
        "fill a table over pairs of children",
        "extend the table by skipping or matching one child pair",
        "add the matched product to the table entry",
        "the root pair value is the subset tree kernel",
    ],
};

export default module;
