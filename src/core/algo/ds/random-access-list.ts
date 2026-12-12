/**
 * random-access-list.ts – Binary Random-Access List.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A random-access list is a persistent sequence built from a list of perfect
 * binary trees whose sizes are powers of two, mirroring the binary digits of
 * the length. Consing is the increment of a binary counter: a new leaf merges
 * with an equal-sized tree into a tree of double the size. Lookup skips whole
 * trees, then descends one tree using the size of the left subtree. The result
 * is O(1) amortized cons and O(log n) lookup while every old version stays
 * usable.
 *
 * This is distinct from a persistent vector (a wide trie with a tail buffer)
 * and from a skew binary list (skew binary digits). Here the digits are plain
 * binary and each tree is a perfect binary tree stored in preorder.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   cons:   O(1) amortized
 *   lookup: O(log n)
 *   space:  O(n) shared across versions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each tree root is a NODE on its own row of the forest.
 *   - A lookup path is COMPARING; the newly linked root is ACTIVE.
 *   - The logical array is echoed in the frame metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Tree sizes are powers of two.
 *   - The preorder walk of the trees equals the logical sequence.
 *   - No mutation: cons and tail build new roots and share the old ones.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface RTree {
    value: number;
    left: RTree | null;
    right: RTree | null;
    size: number;
}

type ROp =
    | { op: "cons"; value: number }
    | { op: "lookup"; index: number }
    | { op: "head" }
    | { op: "tail" };

const leaf = (value: number): RTree => ({ value, left: null, right: null, size: 1 });

const link = (value: number, left: RTree, right: RTree): RTree => ({
    value,
    left,
    right,
    size: 1 + left.size + right.size,
});

const cons = (value: number, trees: RTree[]): RTree[] => {
    if (trees.length >= 2 && trees[0].size === trees[1].size) {
        return [link(value, trees[0], trees[1]), ...trees.slice(2)];
    }
    return [leaf(value), ...trees];
};

const flatten = (trees: RTree[]): number[] => {
    const out: number[] = [];
    const walk = (tree: RTree | null): void => {
        if (!tree) return;
        out.push(tree.value);
        walk(tree.left);
        walk(tree.right);
    };
    for (const tree of trees) walk(tree);
    return out;
};

const descend = (tree: RTree, index: number, path: string[]): number => {
    let node: RTree = tree;
    let i = index;
    while (true) {
        if (i === 0) {
            path.push("root");
            return node.value;
        }
        i -= 1;
        const leftSize = node.left?.size ?? 0;
        if (i < leftSize) {
            path.push("L");
            node = node.left as RTree;
        } else {
            i -= leftSize;
            path.push("R");
            node = node.right as RTree;
        }
    }
};

const lookup = (
    trees: RTree[],
    index: number,
): { value: number | undefined; path: string[]; treeIndex: number } => {
    const path: string[] = [];
    let i = index;
    for (let t = 0; t < trees.length; t += 1) {
        const tree = trees[t];
        if (i < tree.size) {
            return { value: descend(tree, i, path), path, treeIndex: t };
        }
        path.push(`skip-${t}`);
        i -= tree.size;
    }
    return { value: undefined, path, treeIndex: -1 };
};

const tail = (trees: RTree[]): RTree[] => {
    if (trees.length === 0) return trees;
    const first = trees[0];
    if (!first.left || !first.right) return trees.slice(1);
    return [first.left, first.right, ...trees.slice(1)];
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { operations?: ROp[] } | null) ?? {};
    const operations: ROp[] = Array.isArray(task.operations)
        ? task.operations.slice(0, 40)
        : [
              { op: "cons", value: 1 },
              { op: "cons", value: 2 },
              { op: "cons", value: 3 },
              { op: "lookup", index: 1 },
              { op: "tail" },
              { op: "cons", value: 4 },
              { op: "head" },
              { op: "lookup", index: 2 },
          ];

    let trees: RTree[] = [];
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: Set<string>,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        trees.forEach((tree, treeIndex) => {
            const walk = (node: RTree, id: string, depth: number): void => {
                const state: EntityState = highlight.has(id)
                    ? "comparing"
                    : highlight.has(`${id}-new`)
                      ? "active"
                      : "visited";
                entities.push({
                    id,
                    type: "node",
                    label: `${node.value}·${node.size}`,
                    value: node.value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { depth, tree: treeIndex, size: node.size },
                });
                if (node.left) {
                    edges.push({
                        id: `${id}-L`,
                        sourceId: id,
                        targetId: `${id}L`,
                        label: "L",
                        state: "idle",
                        directed: true,
                    });
                    walk(node.left, `${id}L`, depth + 1);
                }
                if (node.right) {
                    edges.push({
                        id: `${id}-R`,
                        sourceId: id,
                        targetId: `${id}R`,
                        label: "R",
                        state: "idle",
                        directed: true,
                    });
                    walk(node.right, `${id}R`, depth + 1);
                }
            };
            walk(tree, `t${treeIndex}`, 0);
        });
        if (entities.length === 0) {
            entities.push({
                id: "empty",
                type: "node",
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { depth: 0, tree: -1, size: 0 },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                array: flatten(trees).join(","),
                sizes: trees.map((tree) => tree.size).join(","),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap("Empty random-access list: no trees, so the sequence is empty.", 0, new Set(), {
        operation: -1,
    });

    let operationIndex = 0;
    for (const operation of operations) {
        if (operation.op === "cons") {
            const before = trees[0]?.size ?? 0;
            const second = trees[1]?.size ?? 0;
            const merged = trees.length >= 2 && before === second;
            trees = cons(operation.value, trees);
            yield snap(
                merged
                    ? `cons(${operation.value}): the first two trees had equal size, so they link under the new root.`
                    : `cons(${operation.value}): prepend a single-leaf tree; no equal pair to merge.`,
                merged ? 1 : 2,
                new Set([`t0-new`]),
                { operation: operationIndex, pushed: operation.value },
            );
        } else if (operation.op === "lookup" || operation.op === "head") {
            const index = operation.op === "lookup" ? Math.max(0, Math.trunc(operation.index)) : 0;
            const found = lookup(trees, index);
            const path = new Set<string>(found.treeIndex >= 0 ? [`t${found.treeIndex}`] : []);
            const highlight = new Set<string>();
            if (found.treeIndex >= 0) {
                let id = `t${found.treeIndex}`;
                highlight.add(id);
                for (const hop of found.path) {
                    if (hop === "root") break;
                    if (hop === "L" || hop === "R") {
                        id = `${id}${hop}`;
                        highlight.add(id);
                    }
                }
            }
            yield snap(
                found.value === undefined
                    ? `${operation.op === "head" ? "head" : `lookup(${index})`}: index ${index} is past the end.`
                    : `${operation.op === "head" ? "head" : `lookup(${index})`}: descend to ${found.value}.`,
                3,
                path,
                { operation: operationIndex, index, result: found.value ?? null },
            );
            yield snap(
                `Inside tree ${found.treeIndex >= 0 ? found.treeIndex : "-"}: each step uses the left subtree size to choose L or R.`,
                4,
                highlight,
                { operation: operationIndex, index, result: found.value ?? null },
            );
        } else {
            const removed = lookup(trees, 0).value;
            trees = tail(trees);
            yield snap(
                removed === undefined
                    ? "tail: the list is already empty."
                    : `tail: drop ${removed}; a non-leaf tree splits into its two subtrees.`,
                5,
                new Set(),
                { operation: operationIndex, removed: removed ?? null },
            );
        }
        operationIndex += 1;
    }

    yield snap(`Done: the persistent list holds [${flatten(trees).join(", ")}].`, 6, new Set(), {
        operation: operationIndex,
    });
}

const module: AlgorithmModule = {
    id: "random-access-list",
    name: "Random-Access List",
    category: "data-structures",
    complexity: { time: "O(1) cons, O(log n) lookup", space: "O(n) shared" },
    defaultInput: {
        operations: [
            { op: "cons", value: 1 },
            { op: "cons", value: 2 },
            { op: "cons", value: 3 },
            { op: "lookup", index: 1 },
            { op: "tail" },
            { op: "cons", value: 4 },
            { op: "head" },
            { op: "lookup", index: 2 },
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty random-access list: no trees",
        "cons x: if the first two trees have equal size, link them under x",
        "otherwise prepend a single-leaf tree holding x",
        "lookup i: skip whole trees until the tree containing i",
        "inside that tree, use the left subtree size to descend",
        "head: lookup 0; tail: split the first tree into its two subtrees",
        "done: a persistent array with O(log n) lookup",
    ],
    education: {
        intuition:
            "A random-access list treats the length of a sequence like a binary number. Each set bit is a perfect binary tree of that power-of-two size, and the trees are kept in order. Consing adds one, which is the binary increment: a new leaf merges with an equal-sized neighbor into a tree twice as large. Lookup skips whole trees using their sizes, then walks down one tree. Because cons and tail only allocate a few new nodes, every earlier version remains available.",
        invariants: [
            "Every tree is a perfect binary tree whose size is a power of two.",
            "The preorder walk of the trees, left to right, equals the logical sequence.",
            "Cons, head, and tail never mutate an existing tree; they share subtrees.",
            "The number of trees is O(log n).",
        ],
        correctness:
            "The concatenation invariant is the core argument. A leaf holds exactly one element. When two equal trees are linked under a new value, the new preorder is the new value followed by the old trees, which is exactly the sequence after a cons. When sizes differ, the new leaf is its own one-element sequence at the front. Lookup subtracts whole tree sizes until the index falls inside a tree, and inside a tree it uses the left subtree size to pick the only subtree that can contain the index. Tail removes the first element by dropping a leaf or splitting a non-leaf into its two subtrees, whose concatenation is the old sequence minus its root.",
        complexityRationale:
            "Cons inspects only the first two trees and allocates a constant number of nodes, so it is O(1) per call and O(1) amortized over a sequence, exactly like a binary counter. A tree of size 2^k has height k, and there are O(log n) trees, so lookup is O(log n). Tail is O(1) because it only splits one tree. Old versions share untouched trees, so the total space is O(n).",
        uses: [
            "Persistent arrays in functional languages",
            "Undo logs that need cheap access to any earlier version",
            "Snapshotting a sequence without copying it",
        ],
        references: [
            "Chris Okasaki, Purely Functional Data Structures, Chapter 9",
            "Chris Okasaki, \"Purely Functional Random-Access Lists\", 1995",
        ],
        workedExample:
            "Cons 1, 2, 3: after 1 the list is one leaf; 2 makes two equal leaves that merge into a size-3 tree with 2 at the root; 3 is prepended as a leaf, so the forest is [leaf 3, tree 2(1,1)]. The preorder is 3, 2, 1, matching the sequence. Lookup 1 skips the leaf and descends the size-3 tree to its left child, returning 2. Tail drops the leaf 3, leaving the size-3 tree.",
    },
};

export default module;
