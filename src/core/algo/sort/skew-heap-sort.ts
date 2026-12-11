/**
 * skew-heap-sort.ts – Skew Heap Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A skew heap is a self-adjusting binary min-heap with no balance information
 * at all. Merging two skew heaps is recursive: the smaller root wins, its two
 * children are swapped, and the new left child is merged with the other heap.
 * The unconditional child swap is what keeps the tree from degenerating over a
 * sequence of operations, in an amortized sense. Sorting is then just n
 * insertions followed by n delete-min operations. Every extracted value is the
 * current minimum, so the output grows in sorted order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) amortized
 *   Space: O(n) for the heap nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The heap is drawn in level order, followed by the input not yet inserted.
 *   - The sorted output prefix is GREEN (sorted).
 *   - The heap root, which is the next minimum, is GOLD (pivot).
 *   - A freshly inserted value is RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable.
 *   - Meldable: two heaps combine in one operation.
 *   - The tree shape depends on the insertion order, but the output does not.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A node of the skew heap. */
interface SkewNode {
    value: number;
    left: SkewNode | null;
    right: SkewNode | null;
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

/**
 * The Skew Heap Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const source = Array.isArray(input) ? [...(input as number[])] : [6, 3, 8, 1, 5, 9, 2, 7];

    let step = 0;
    let comparisons = 0;
    let melds = 0;
    let root: SkewNode | null = null;
    const output: number[] = [];
    const pending = [...source];

    /** Level-order values of a heap, used for the bar display. */
    const levelOrder = (start: SkewNode | null): number[] => {
        const values: number[] = [];
        const queue: SkewNode[] = [];
        if (start) {
            queue.push(start);
        }
        while (queue.length > 0) {
            const node = queue.shift() as SkewNode;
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

    /** The display is the sorted prefix, then the heap, then unread input. */
    const display = (): number[] => [...output, ...levelOrder(root), ...pending];

    /** Merge two skew heaps and return the new root. */
    const merge = (a: SkewNode | null, b: SkewNode | null): SkewNode | null => {
        if (!a) {
            return b;
        }
        if (!b) {
            return a;
        }
        comparisons += 1;
        if (a.value > b.value) {
            const swap = a;
            a = b;
            b = swap;
        }
        // The defining step: swap children unconditionally.
        const left = a.left;
        a.left = a.right;
        a.right = left;
        melds += 1;
        a.left = merge(a.left, b);
        return a;
    };

    // Frame 0: empty heap, everything pending.
    yield {
        stepNumber: step,
        entities: makeBars(display()),
        edges: [],
        description: "Initial array – the skew heap starts empty.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, melds },
    };
    step += 1;

    // Phase 1: insert everything.
    for (const value of source) {
        pending.shift();
        root = merge(root, { value, left: null, right: null });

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
            description: `Inserted ${value} – heap now holds ${heapValues.length} values.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, melds },
        };
        step += 1;
    }

    // Phase 2: repeatedly extract the minimum.
    while (root) {
        const minimum = root.value;
        root = merge(root.left, root.right);
        yield {
            stepNumber: step,
            entities: makeBars(display(), new Map<number, EntityState>()),
            edges: [],
            description: `Merged the children of ${minimum} back into one heap.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { comparisons, melds },
        };
        step += 1;
        output.push(minimum);

        const states = new Map<number, EntityState>();
        output.forEach((_, index) => states.set(index, "sorted"));
        if (root) {
            states.set(output.length, "pivot");
        }
        yield {
            stepNumber: step,
            entities: makeBars(display(), states),
            edges: [],
            description: `Extracted the minimum ${minimum} – output grows to ${output.length}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, melds },
        };
        step += 1;
    }

    // Final frame: the output prefix is the whole sorted array.
    const sortedStates = new Map<number, EntityState>();
    output.forEach((_, index) => sortedStates.set(index, "sorted"));
    yield {
        stepNumber: step,
        entities: makeBars(output, sortedStates),
        edges: [],
        description: `Array sorted with ${comparisons} comparisons and ${melds} melds.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, melds, values: [...output] },
    };
}

/** The Skew Heap Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "skew-heap-sort",
    name: "Skew Heap Sort",
    category: "sorting",
    complexity: { time: "O(n log n) amortized", space: "O(n)" },
    defaultInput: [6, 3, 8, 1, 5, 9, 2, 7],
    visualType: "array",
    run,
    pseudocode: [
        "start: heap ← empty, output ← empty",
        "insert x: heap ← merge(heap, node(x)); if either heap is empty return the other",
        "make the smaller root the result and swap its children; merge the result's left child with the other heap",
        "extract: append the heap root to output; merge its children; repeat until the heap is empty",
        "done: output is sorted",
    ],
    education: {
        intuition:
            "A skew heap is a heap that stays usable without any stored balance data. Every merge swaps the winner's children, which sounds arbitrary but spreads work across the tree over time. Sorting is simply inserting everything, then repeatedly pulling out the minimum.",
        invariants: [
            "The heap property holds: every parent is at most its children.",
            "The output prefix contains the smallest extracted values in sorted order.",
            "The heap contains exactly the input values not yet extracted.",
        ],
        correctness:
            "Merge returns a heap whose root is the smaller of the two roots and whose children are merges of the remaining heaps, so the heap property holds by induction. The root is therefore the global minimum. Appending it to the output and merging its two subtrees repeats the argument on the remaining values.",
        complexityRationale:
            "A merge walks down the right spine of one heap, and the child swaps keep the amortized right-spine length logarithmic. With n insertions and n extractions the total is O(n log n) amortized. The heap stores one node per value, so space is O(n).",
        uses: [
            "Meldable priority queues",
            "Graph algorithms that need to merge heaps",
            "Teaching amortized analysis without balance metadata",
        ],
        references: [
            "Sleator and Tarjan, Self-Adjusting Heaps (1986)",
            "Okasaki, Purely Functional Data Structures, Chapter 3",
        ],
        workedExample:
            "Insert 5 then 2: merge swaps the winner 2's children and links 5 as a child → root 2 with child 5. Insert 9: 2 stays root, 9 joins the merged subtree. Extract-min returns 2 and merges its two subtrees, leaving 5 and 9 to be melded.",
    },
};

export default module;
