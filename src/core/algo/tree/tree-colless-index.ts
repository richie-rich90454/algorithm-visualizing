/**
 * tree-colless-index.ts – Colless Imbalance Index of a Rooted Binary Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Colless index measures how lopsided a rooted binary tree is. For every
 * internal node with two children it compares the number of leaves below the
 * left child with the number below the right child, and adds the absolute
 * difference. A perfectly balanced tree scores 0; a caterpillar scores the
 * maximum possible.
 *
 * The leaf counts are obtained with one post-order pass: a leaf counts as one,
 * and an internal node adds the counts of its children.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every node is visited once
 *   Space: O(n) – parent map, children lists, and leaf counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - Nodes whose leaf count is known are GREEN (sorted).
 *   - The final tree is CYAN (path) with the total in the caption.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Defined only for rooted binary trees.
 *   - Equals 0 exactly when every internal node has equally sized halves.
 *   - Used as a tree-shape statistic in phylogenetics and as an imbalance
 *     measure for binary search trees.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Parents = Record<string, string | null>;

const DEFAULT_PARENT_MAP: Parents = {
    R: null,
    X: "R",
    Y: "R",
    P: "X",
    L3: "X",
    U: "Y",
    L7: "Y",
    L1: "P",
    L2: "P",
    V: "U",
    L4: "U",
    L5: "V",
    L6: "V",
};

const DEFAULT_IDS = ["R", "X", "Y", "P", "U", "V", "L1", "L2", "L3", "L4", "L5", "L6", "L7"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { parentMap?: Parents; ids?: string[] } | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT_MAP),
    );
    const ids = task.ids ?? DEFAULT_IDS;

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    const roots: string[] = [];
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        } else {
            roots.push(id);
        }
    }

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield snap("Root the binary tree and prepare a post-order walk.", 0, {
        nodes: ids.length,
        roots: roots.length,
    });

    if (ids.length === 0) {
        yield snap("Empty tree – the Colless index is 0.", 5, { colless: 0 });
        return;
    }

    // Iterative post-order: children are finished before their parent.
    const order: string[] = [];
    const stack: Array<{ id: string; phase: number }> = roots
        .map((id) => ({ id, phase: 0 }))
        .reverse();
    const scheduled = new Set<string>(stack.map((entry) => entry.id));
    while (stack.length > 0) {
        const top = stack[stack.length - 1] as { id: string; phase: number };
        const kids = children.get(top.id) ?? [];
        if (top.phase < kids.length) {
            const kid = kids[top.phase] as string;
            top.phase += 1;
            if (!scheduled.has(kid)) {
                scheduled.add(kid);
                stack.push({ id: kid, phase: 0 });
            }
        } else {
            stack.pop();
            order.push(top.id);
        }
    }

    const leafCount = new Map<string, number>();
    let colless = 0;
    let internal = 0;

    for (const id of order) {
        const node = nodeById.get(`node-${id}`);
        if (node) {
            node.state = "comparing";
        }
        const kids = children.get(id) ?? [];
        yield snap(`Visit ${id} in post-order (${kids.length} child(ren)).`, 1, {
            node: id,
            children: kids.length,
        });

        let count = 0;
        if (kids.length === 0) {
            count = 1;
            yield snap(`${id} is a leaf, so it contributes one leaf.`, 2, { node: id, leaves: 1 });
        } else {
            for (const kid of kids) {
                count += leafCount.get(kid) ?? 0;
            }
            internal += 1;
            yield snap(
                `${id} sums its children's leaf counts: ${kids
                    .map((kid) => `${kid}=${leafCount.get(kid) ?? 0}`)
                    .join(" + ")} = ${count}.`,
                3,
                { node: id, leaves: count },
            );
        }
        leafCount.set(id, count);

        if (kids.length === 2) {
            const left = leafCount.get(kids[0] as string) ?? 0;
            const right = leafCount.get(kids[1] as string) ?? 0;
            const contribution = Math.abs(left - right);
            colless += contribution;
            yield snap(
                `At ${id}: |${left} − ${right}| = ${contribution}; Colless total is ${colless}.`,
                4,
                { node: id, contribution, colless },
            );
        }

        if (node) {
            node.state = "sorted";
        }
    }

    for (const node of nodes) {
        node.state = "path";
    }
    for (const edge of edges) {
        edge.state = "path";
    }
    const totalLeaves = ids.filter((id) => (children.get(id) ?? []).length === 0).length;
    yield snap(`Done – the Colless index is ${colless} over ${totalLeaves} leaves.`, 5, {
        colless,
        leaves: totalLeaves,
        internal,
    });
}

const module: AlgorithmModule = {
    id: "tree-colless-index",
    name: "Colless Tree Imbalance",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { parentMap: DEFAULT_PARENT_MAP, ids: DEFAULT_IDS },
    visualType: "tree",
    run,
    pseudocode: [
        "root the binary tree and list nodes in post-order",
        "for each node, count the leaves in its subtree",
        "a leaf contributes one leaf",
        "an internal node sums its children's leaf counts",
        "add |left leaves − right leaves| to the Colless index",
        "done: return the total imbalance",
    ],
    education: {
        intuition:
            "The Colless index asks how evenly a binary tree splits its leaves at every branching point. Each internal node compares the leaf counts of its two sides, and the absolute difference is its imbalance. Summing over all internal nodes gives one number that is zero for a perfectly balanced tree and grows as the tree becomes more lopsided.",
        invariants: [
            "After a node is processed, its stored leaf count equals the number of leaves in its subtree.",
            "Post-order guarantees both children are processed before their parent.",
            "The running total equals the sum of imbalances of all binary nodes processed so far.",
        ],
        correctness:
            "The leaf count of a node is one for a leaf and the sum of the children's counts otherwise, which is exactly the number of leaves below it by induction on subtree height. At every binary node the algorithm adds the absolute difference of the two child counts, which is precisely that node's term in the Colless definition. Summing all terms therefore yields the Colless index, and the post-order guarantees every term is added once.",
        complexityRationale:
            "The post-order touches each node and each parent-child link exactly once, so the leaf-count pass is linear. The children lists, leaf-count table, and frame snapshots each hold O(n) items, giving O(n) space.",
        uses: [
            "Measuring the balance of phylogenetic trees",
            "Comparing the shape of binary search trees built from different insert orders",
            "Detecting skew in hierarchical clustering dendrograms",
            "Benchmarking tree data structures under adversarial inputs",
        ],
        references: [
            "D. H. Colless, Review of the phylogenetic reconstruction program PHYLIP, Systematic Zoology 29 (1980)",
            "M. G. Blum and O. Francois, On statistical tests of phylogenetic tree imbalance: the Sackin and other indices revisited, Mathematical Biosciences 195 (2005)",
            "M. Steel, Phylogeny: Discrete and Random Processes in Evolution, SIAM (2016)",
        ],
        workedExample:
            "Take a root whose left child has 3 leaves and right child has 4. The root contributes |3 − 4| = 1. If the left child itself splits 2 and 1 it contributes 1, and the right child splits 2 and 2 it contributes 0, for a total of 2. A balanced 4-leaf tree, by contrast, contributes 0 at every node.",
    },
};

export default module;
