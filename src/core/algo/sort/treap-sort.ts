/**
 * treap-sort.ts – Treap Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A treap combines a binary search tree on the values with a heap on random
 * priorities: it is a BST by key and a min-heap by priority. Inserting a value
 * first descends like an ordinary BST, then rotates it upward while its
 * priority is smaller than its parent's. Because priorities are random, the
 * tree stays balanced in expectation even when the input is already ordered.
 * Once every value is inserted, repeatedly removing the leftmost node (the
 * minimum) produces the sorted sequence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) expected
 *   Space: O(n) for the tree nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The treap is drawn in level order, followed by the unread input.
 *   - The sorted output prefix is GREEN (sorted).
 *   - The newly inserted value is RED (swapped).
 *   - The node that will be removed next is GOLD (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable in this form (equal keys go right).
 *   - Randomized but deterministic here: a fixed seed makes every run
 *     produce the same priorities and therefore the same frames.
 *   - Expected height is O(log n).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A treap node: BST by `value`, min-heap by `priority`. */
interface TreapNode {
    value: number;
    priority: number;
    left: TreapNode | null;
    right: TreapNode | null;
}

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with initial positions.
 */
function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** A tiny deterministic PRNG (mulberry32) so priorities are reproducible. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * The Treap Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const source = Array.isArray(input) ? [...(input as number[])] : [5, 2, 8, 1, 9, 3, 7, 4];
    const random = makeRandom(0x9e3779b9);

    let step = 0;
    let comparisons = 0;
    let rotations = 0;
    let root: TreapNode | null = null;
    const output: number[] = [];
    const pending = [...source];

    /** Level-order values of the treap. */
    const levelOrder = (start: TreapNode | null): number[] => {
        const values: number[] = [];
        const queue: TreapNode[] = [];
        if (start) {
            queue.push(start);
        }
        while (queue.length > 0) {
            const node = queue.shift() as TreapNode;
            values.push(node.value);
            if (node.left) {
                queue.push(node.left);
            }
            if (node.right) {
                queue.push(node.right);
            }
        }
        return values;
    };

    /** Display = sorted output, then the treap, then the unread input. */
    const display = (): number[] => [...output, ...levelOrder(root), ...pending];

    const rotateRight = (node: TreapNode): TreapNode => {
        const left = node.left as TreapNode;
        node.left = left.right;
        left.right = node;
        rotations += 1;
        return left;
    };

    const rotateLeft = (node: TreapNode): TreapNode => {
        const right = node.right as TreapNode;
        node.right = right.left;
        right.left = node;
        rotations += 1;
        return right;
    };

    /** Insert a value into the treap, rotating it up by priority. */
    const insert = (node: TreapNode | null, value: number, priority: number): TreapNode => {
        if (!node) {
            return { value, priority, left: null, right: null };
        }
        comparisons += 1;
        if (value < node.value) {
            node.left = insert(node.left, value, priority);
            if ((node.left as TreapNode).priority < node.priority) {
                return rotateRight(node);
            }
        } else {
            node.right = insert(node.right, value, priority);
            if ((node.right as TreapNode).priority < node.priority) {
                return rotateLeft(node);
            }
        }
        return node;
    };

    /** Remove the leftmost (minimum) node and return the new subtree. */
    const removeMin = (node: TreapNode | null): TreapNode | null => {
        if (!node) {
            return null;
        }
        if (!node.left) {
            return node.right;
        }
        node.left = removeMin(node.left);
        return node;
    };

    // Frame 0: empty treap.
    yield {
        stepNumber: step,
        entities: makeBars(display()),
        edges: [],
        description: "Initial array – the treap starts empty with a fixed random seed.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, rotations },
    };
    step += 1;

    // Phase 1: insert every value.
    for (const value of source) {
        pending.shift();
        root = insert(root, value, random());

        const states = new Map<number, EntityState>();
        const heapValues = levelOrder(root);
        const insertedAt = heapValues.indexOf(value);
        if (insertedAt >= 0) {
            states.set(insertedAt, "swapped");
        }
        yield {
            stepNumber: step,
            entities: makeBars(display(), states),
            edges: [],
            description: `Inserted ${value} – treap now holds ${heapValues.length} values.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, rotations },
        };
        step += 1;
    }

    // Phase 2: repeatedly remove the minimum.
    while (root) {
        const minimum = root;
        let leftmost = root;
        while (leftmost.left) {
            leftmost = leftmost.left;
        }
        const minValue = leftmost.value;
        yield {
            stepNumber: step,
            entities: makeBars(display(), new Map<number, EntityState>([[output.length, "pivot"]])),
            edges: [],
            description: `Leftmost node holds the minimum ${minValue}; removing it.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { comparisons, rotations },
        };
        step += 1;
        root = removeMin(root);

        output.push(minValue);

        const states = new Map<number, EntityState>();
        output.forEach((_, index) => states.set(index, "sorted"));
        if (root) {
            states.set(output.length, "pivot");
        }
        yield {
            stepNumber: step,
            entities: makeBars(display(), states),
            edges: [],
            description: `Removed the minimum ${minValue} (root was ${minimum.value}) – output grows to ${output.length}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, rotations },
        };
        step += 1;
    }

    // Final frame: the output is fully sorted.
    const sortedStates = new Map<number, EntityState>();
    output.forEach((_, index) => sortedStates.set(index, "sorted"));
    yield {
        stepNumber: step,
        entities: makeBars(output, sortedStates),
        edges: [],
        description: `Array sorted with ${comparisons} comparisons and ${rotations} rotations.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, rotations, values: [...output] },
    };
}

/** The Treap Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "treap-sort",
    name: "Treap Sort",
    category: "sorting",
    complexity: { time: "O(n log n) expected", space: "O(n)" },
    defaultInput: [5, 2, 8, 1, 9, 3, 7, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start: treap ← empty, priorities from a fixed seed",
        "for each value x: treap ← insert(treap, x); descend by BST order, then rotate up while priority is out of order",
        "smaller priority means closer to the root; after all inserts: repeatedly remove the leftmost node",
        "append the removed minimum to the output",
        "done: the output is sorted",
    ],
    education: {
        intuition:
            "Take a binary search tree and give every node a random priority that must decrease toward the root. Rotations enforce that rule, and the randomness keeps the tree shallow no matter what order the values arrive in. Pulling out the leftmost node over and over is then just an in-order walk.",
        invariants: [
            "In-order traversal of the treap lists the inserted values in sorted order.",
            "Every parent has a smaller priority than its children.",
            "The output prefix holds the smallest removed values in sorted order.",
        ],
        correctness:
            "Insertion preserves the BST property and restores the heap property with rotations. The leftmost node is the BST minimum, so removing it and repeating yields sorted output. Random priorities make the expected height logarithmic, so each operation is cheap on average.",
        complexityRationale:
            "Expected depth is O(log n), and insertion or deletion touches one root-to-leaf path, so n operations cost O(n log n) expected. Each node is stored once, giving O(n) space. The seeded generator keeps the run deterministic.",
        uses: [
            "Ordered maps and sets with simple balancing",
            "Teaching randomized data structures",
            "Situations where split and merge matter more than strict balance",
        ],
        references: [
            "Seidel and Aragon, Randomized Search Trees (1989)",
            "Aragon and Seidel, Randomized Search Trees (1989)",
        ],
        workedExample:
            "Insert 4, 2, 5 with priorities 0.7, 0.2, 0.9. After 4 and 2, 2 has the smaller priority and rotates above 4. Inserting 5 hangs it right of 4. Removing the leftmost node returns 2, then 4, then 5.",
    },
};

export default module;
