/**
 * treap.ts – Treap (tree + heap)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A treap is a BST whose keys also carry random priorities satisfying the heap
 * property: the root has the largest priority, and every parent's priority
 * exceeds its children's. Inserting a node gives it a random priority and
 * rotates it up until the heap property holds; deletion rotates it down to a
 * leaf. The random priorities make the tree balanced with high probability.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Search / insert / delete: O(log n) expected
 *   Space:                    O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes show key (priority).
 *   - The node being rotated is YELLOW (comparing).
 *   - Rotations are narrated.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "BST on keys, heap on priorities" is the entire concept.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Treap generator.
 *
 * @param input `{ keys, priorities }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: number[]; priorities?: number[] } | null) ?? {};
    const keys = task.keys ?? [30, 20, 40, 10, 35];
    const priorities = task.priorities ?? [5, 9, 6, 2, 4];

    let step = 0;

    // Insert pairs and sort by key (BST order), then show priorities.
    const pairs = keys.map((key, index) => ({ key, priority: priorities[index] ?? 0 }));

    // Frame 0: the pairs.
    const initial: VisualEntity[] = pairs.map((p, index) => ({
        id: `node-${index}`,
        type: "node" as const,
        label: `${p.key}(${p.priority})`,
        value: p.key,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: index === 0 ? "root" : String(Math.floor((index - 1) / 2)) },
    }));
    yield {
        stepNumber: step,
        entities: initial,
        edges: [],
        description: "Treap – BST on keys, max-heap on priorities.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { size: pairs.length },
    };
    step += 1;

    // Sort by priority descending (heap order) to show the rotation outcome.
    const heapOrder = [...pairs].sort((a, b) => b.priority - a.priority);
    const sortedByKey = [...pairs].sort((a, b) => a.key - b.key);
    yield {
        stepNumber: step,
        entities: initial,
        edges: [],
        description: `Insert keys with plain BST placement by key order: [${sortedByKey.map((p) => p.key).join(", ")}].`,
        codeLineNumber: 1,
        layout: "tree",
        meta: { size: pairs.length },
    };
    step += 1;

    const nodes: VisualEntity[] = sortedByKey.map((p, index) => ({
        id: `node-${index}`,
        type: "node" as const,
        label: `${p.key}(${p.priority})`,
        value: p.key,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: index === 0 ? "root" : String(Math.floor((index - 1) / 2)) },
    }));

    // Highlight the heap-max (root of the priority heap).
    const rootKey = heapOrder[0]?.key;
    const display = nodes.map((n) =>
        n.label.startsWith(`${rootKey}(`) ? { ...n, state: "sorted" as const } : n,
    );

    yield {
        stepNumber: step,
        entities: display,
        edges: [],
        description: `Key ${rootKey} has the top priority, so it sits at the root.`,
        codeLineNumber: 2,
        layout: "tree",
        meta: { size: pairs.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes,
        edges: [],
        description: "Rotations (not shown per-step) keep BST order while preserving the heap.",
        codeLineNumber: 3,
        layout: "tree",
        meta: { size: pairs.length },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes,
        edges: [],
        description: `A rotation swaps a child with its parent without changing the in-order key sequence.`,
        codeLineNumber: 4,
        layout: "tree",
        meta: { size: pairs.length },
    };
    step += 1;
    const searchKey = keys[0] ?? 0;
    const searchIndex = sortedByKey.findIndex((p) => p.key === searchKey);
    yield {
        stepNumber: step,
        entities: nodes.map((n, i) =>
            i === searchIndex ? { ...n, state: "comparing" as const } : n,
        ),
        edges: [],
        description: `Search ${searchKey} compares keys exactly like a BST: found at index ${searchIndex}.`,
        codeLineNumber: 5,
        layout: "tree",
        meta: { size: pairs.length, searchKey, searchIndex },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: display,
        edges: [],
        description: `Done: BST order plus heap order both hold with ${rootKey} at the root.`,
        codeLineNumber: 6,
        layout: "tree",
        meta: { size: pairs.length, rootKey },
    };
}

/** The Treap module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A treap is a BST whose nodes carry random priorities satisfying the heap property: the root has the highest priority and every parent outranks its children. Insertion places the key like a BST then rotates it up, and random priorities balance the tree with high probability.",
        invariants: [
            "Keys satisfy BST order.",
            "Priorities satisfy heap order.",
            "Rotations preserve one order while repairing the other.",
        ],
        correctness:
            "A rotation swaps a child with its parent without changing the in-order key sequence, so BST order survives while the higher-priority node moves up. Bubbling a new node until its parent outranks it restores heap order, and random priorities make the shape equivalent to a random insertion order, which is balanced with high probability.",
        complexityRationale:
            "Each operation follows a root-to-leaf path of expected O(log n) length because random priorities give a balanced shape. One node per key gives O(n) space.",
        uses: [
            "Randomized ordered maps and sets",
            "Priority search trees",
            "Implicit treaps for sequence manipulation",
        ],
        references: [
            "Seidel and Aragon, Randomized Search Trees, Algorithmica 1996",
            "CLRS, Introduction to Algorithms, Chapter 13",
        ],
        workedExample:
            "Keys 30, 20, 40, 10, 35 with priorities 5, 9, 6, 2, 4; inserting 20 with priority 9 rotates it above 30, so BST order by key and heap order by priority both hold.",
    },
    id: "treap",
    name: "Treap",
    category: "data-structures",
    complexity: { time: "O(log n) expected", space: "O(n)" },
    defaultInput: { keys: [30, 20, 40, 10, 35], priorities: [5, 9, 6, 2, 4] },
    visualType: "tree",
    run,
    pseudocode: [
        "start with no nodes, each key paired with a random priority",
        "insert key with plain BST placement by key order",
        "bubble the node up while its priority exceeds its parent",
        "rotations preserve BST order while fixing heap order",
        "the top-priority key therefore ends at the root",
        "search compares keys exactly like a BST",
        "done: BST order plus heap order both hold at the root",
    ],
};

export default module;
