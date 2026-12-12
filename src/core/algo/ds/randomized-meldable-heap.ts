/**
 * randomized-meldable-heap.ts – Randomized Meldable Heap.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A meldable heap is a heap-ordered binary tree supporting meld in logarithmic
 * expected time. To meld two heaps, the larger root becomes the root and the
 * other heap is melded into one of its children chosen at random. Push is a
 * meld with a single node and pop removes the root and melds its two children.
 * The random choice keeps the tree balanced in expectation without storing
 * priorities or balancing factors.
 *
 * This is distinct from a treap (random priorities plus a binary-search
 * property) and from leftist or skew heaps (deterministic rank or swap rules).
 * Here randomness only picks which child absorbs the meld.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   push / pop / meld: O(log n) expected
 *   space:             O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Heap nodes are NODE entities; parent links are directed EDGE entities.
 *   - The current root is ACTIVE; the node being melded is COMPARING.
 *   - The chosen child for the last meld is echoed in the metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every parent is at least as large as its children (max-heap).
 *   - The root is the maximum of the heap.
 *   - A deterministic pseudo-random stream makes frames reproducible.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HNode {
    value: number;
    left: HNode | null;
    right: HNode | null;
    size: number;
}

type HeapOp = { op: "push"; value: number } | { op: "pop" };

const sizeOf = (node: HNode | null): number => (node ? node.size : 0);

const collect = (node: HNode | null, out: number[] = []): number[] => {
    if (!node) return out;
    out.push(node.value);
    collect(node.left, out);
    collect(node.right, out);
    return out;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { operations?: HeapOp[] } | null) ?? {};
    const operations: HeapOp[] = Array.isArray(task.operations)
        ? task.operations.slice(0, 40)
        : [
              { op: "push", value: 3 },
              { op: "push", value: 7 },
              { op: "push", value: 1 },
              { op: "pop" },
              { op: "push", value: 5 },
              { op: "pop" },
              { op: "pop" },
          ];

    let seed = 0x9e3779b9;
    const nextRandom = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    let lastChoice: "left" | "right" | "none" = "none";

    const meld = (a: HNode | null, b: HNode | null, depth = 0): HNode | null => {
        if (!a) return b;
        if (!b) return a;
        let root = a;
        let other = b;
        if (root.value < other.value) {
            root = b;
            other = a;
        }
        const goLeft = nextRandom() < 0.5;
        if (depth === 0) lastChoice = goLeft ? "left" : "right";
        if (goLeft) root.left = meld(root.left, other, depth + 1);
        else root.right = meld(root.right, other, depth + 1);
        root.size = 1 + sizeOf(root.left) + sizeOf(root.right);
        return root;
    };

    let root: HNode | null = null;
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: Set<string>,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const walk = (node: HNode | null, id: string, depth: number): void => {
            if (!node) return;
            const state: EntityState = highlight.has(id)
                ? highlight.has(`${id}!`)
                    ? "comparing"
                    : "active"
                : "visited";
            entities.push({
                id,
                type: "node",
                label: String(node.value),
                value: node.value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { depth, size: node.size },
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
        walk(root, "n", 0);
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
                metadata: { depth: 0, size: 0 },
            });
        }
        const values = collect(root).sort((a, b) => a - b);
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                size: root?.size ?? 0,
                root: root?.value ?? -1,
                contents: values.join(","),
                max: root?.value ?? -1,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap("Empty meldable heap.", 0, new Set(), {});

    for (const operation of operations) {
        if (operation.op === "push") {
            const value = Math.trunc(operation.value);
            yield snap(`push ${value}: meld the heap with a single node.`, 1, new Set(), {
                pushed: value,
            });
            lastChoice = "none";
            root = meld(root, { value, left: null, right: null, size: 1 });
            yield snap(
                `Meld: the larger root wins, so ${root?.value ?? value} sits at the root.`,
                2,
                new Set(["n"]),
                { pushed: value, choice: lastChoice },
            );
            yield snap(
                `The loser was melded into the ${lastChoice} child; sizes update on the way back.`,
                3,
                new Set([`n${(lastChoice as "left" | "right" | "none") === "left" ? "L" : "R"}!`]),
                { pushed: value, choice: lastChoice },
            );
        } else {
            if (!root) {
                yield snap("pop on an empty heap returns nothing.", 4, new Set(), { result: -1 });
                continue;
            }
            const result = root.value;
            root = meld(root.left, root.right);
            yield snap(`pop returns the maximum ${result}; meld the two children into a new heap.`, 4, new Set(["n"]), {
                result,
                choice: lastChoice,
            });
        }
    }

    yield snap(
        `Done: ${root?.size ?? 0} item(s) left with maximum ${root?.value ?? -1}.`,
        5,
        new Set(),
        {},
    );
}

const module: AlgorithmModule = {
    id: "randomized-meldable-heap",
    name: "Randomized Meldable Heap",
    category: "data-structures",
    complexity: { time: "O(log n) expected", space: "O(n)" },
    defaultInput: {
        operations: [
            { op: "push", value: 3 },
            { op: "push", value: 7 },
            { op: "push", value: 1 },
            { op: "pop" },
            { op: "push", value: 5 },
            { op: "pop" },
            { op: "pop" },
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty meldable heap",
        "push v: meld the heap with a single node v",
        "meld(a, b): the larger root becomes the root",
        "meld the loser into a random child of the winner",
        "pop: read the root, then meld its two children",
        "done: every pop returns the maximum",
    ],
    education: {
        intuition:
            "Meldable heaps make the merge the primitive. Merging two heap-ordered trees is easy: the larger root must stay on top, so the other tree is merged into one of its subtrees. Choosing that subtree at random keeps the work logarithmic in expectation, because each merge follows a random root-to-leaf path. Push becomes a merge with a leaf and pop becomes a merge of the two subtrees under the maximum.",
        invariants: [
            "Every parent value is at least the values of its children.",
            "The root holds the maximum of the heap.",
            "The stored size equals one plus the sizes of both children.",
        ],
        correctness:
            "Meld preserves the heap order: the returned root is the larger of the two roots, and the other tree is melded into one of its children, which is already at most the root. By induction the child remains a valid heap and is still at most the root. Push melds a one-node heap, and pop removes the maximum, which must be the root, then melds the remaining two heaps. The multiset of values is preserved because meld moves nodes without creating or discarding any.",
        complexityRationale:
            "At each meld step the recursion descends into a uniformly random child, so the expected length of the path is the expected height of a random binary tree, O(log n). Push and pop each do one meld, and every node stores one size, O(n) space.",
        uses: [
            "Priority queues when melding two queues is a common operation",
            "Event simulation that merges per-worker queues",
            "Teaching randomized analysis without balancing metadata",
        ],
        references: [
            "Gambin, A. and Malinowski, J., \"Randomized Meldable Priority Queues\", 1998",
            "Okasaki, C., Purely Functional Data Structures, Chapter 3",
        ],
        workedExample:
            "Push 3, then 7. The meld compares roots 3 and 7, keeps 7 on top, and melds 3 into a random child. Push 1: 7 stays on top and 1 is melded below. Pop returns 7 and melds the two remaining subtrees, whose roots are 3 and 1, so 3 becomes the new root. The heap still contains 3 and 1 in heap order.",
    },
};

export default module;
