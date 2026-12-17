/**
 * leftist-heap-sort.ts – Leftist Heap Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A leftist heap is a mergeable min-heap that keeps one extra number per node:
 * the null-path length, or rank. The rank of a node is the length of its
 * shortest path to a missing child, and the invariant is that the left child's
 * rank is never smaller than the right child's. Merging descends only the right
 * spine, whose length is logarithmic by the invariant, then fixes ranks on the
 * way back up. Sorting is n insertions followed by n extract-min operations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) worst case
 *   Space: O(n) – one node per value plus the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The display is the sorted prefix, the heap in level order, then unread input.
 *   - The two roots being compared are YELLOW (comparing).
 *   - A child swap is RED (swapped).
 *   - The sorted prefix is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable.
 *   - Worst-case logarithmic merge, unlike the amortized skew heap.
 *   - The right spine is short, which is why the recursion is cheap.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A node of the leftist heap. */
interface LeftistNode {
    value: number;
    left: LeftistNode | null;
    right: LeftistNode | null;
    rank: number;
}

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current display values.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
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
 * The Leftist Heap Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? [...(input as number[])] : [5, 2, 4, 1, 3, 0];
    const output: number[] = [];
    const pending = [...source];
    let root: LeftistNode | null = null;
    let step = 0;
    let comparisons = 0;
    let swaps = 0;

    const rank = (node: LeftistNode | null): number => (node ? node.rank : 0);

    const levelOrder = (start: LeftistNode | null): number[] => {
        const values: number[] = [];
        const queue: LeftistNode[] = [];
        if (start) queue.push(start);
        while (queue.length > 0) {
            const node = queue.shift() as LeftistNode;
            values.push(node.value);
            if (node.left) queue.push(node.left);
            if (node.right) queue.push(node.right);
        }
        return values;
    };

    const display = (): number[] => [...output, ...levelOrder(root), ...pending];

    const mark = (
        values: number[],
        value: number,
        state: EntityState,
    ): Map<number, EntityState> => {
        const index = values.indexOf(value);
        return index >= 0 ? new Map<number, EntityState>([[index, state]]) : new Map();
    };

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(display(), states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, swaps, extracted: output.length, ...extra },
    });

    /** Merge two leftist heaps, yielding one frame per decision. */
    function* mergeFrames(
        a: LeftistNode | null,
        b: LeftistNode | null,
    ): Generator<VisualFrame, LeftistNode | null, unknown> {
        if (!a) return b;
        if (!b) return a;

        const spine: Array<{ parent: LeftistNode; other: LeftistNode }> = [];
        let currentA: LeftistNode | null = a;
        let currentB: LeftistNode | null = b;

        while (currentA && currentB) {
            comparisons += 1;
            const keepA: boolean = currentA.value <= currentB.value;
            const parent: LeftistNode = keepA ? currentA : currentB;
            const other: LeftistNode = keepA ? currentB : currentA;
            const values = display();
            const states = new Map<number, EntityState>([
                ...mark(values, currentA.value, "comparing"),
                ...mark(values, currentB.value, "highlight"),
            ]);
            yield frame(
                2,
                `Compare roots ${currentA.value} and ${currentB.value}: keep ${parent.value}.`,
                states,
            );
            step += 1;
            spine.push({ parent, other });
            currentA = parent.right;
            currentB = other;
        }

        let merged: LeftistNode | null = currentA ?? currentB;
        for (let index = spine.length - 1; index >= 0; index -= 1) {
            const entry = spine[index] as { parent: LeftistNode; other: LeftistNode };
            const parent = entry.parent;
            parent.right = merged;
            yield frame(
                3,
                `Attach the merged right subtree under ${parent.value}.`,
                mark(display(), parent.value, "highlight"),
            );
            step += 1;

            if (rank(parent.left) < rank(parent.right)) {
                const swap = parent.left;
                parent.left = parent.right;
                parent.right = swap;
                swaps += 1;
            }
            parent.rank = rank(parent.right) + 1;
            yield frame(
                4,
                `Fix ${parent.value}: rank becomes ${parent.rank}.`,
                mark(display(), parent.value, "swapped"),
            );
            step += 1;
            merged = parent;
        }
        return merged;
    }

    // Line 0: empty heap.
    yield frame(0, "Initial array – the leftist heap starts empty.");
    step += 1;

    // Phase 1: insert every value.
    for (const value of source) {
        root = yield* mergeFrames(root, { value, left: null, right: null, rank: 1 });
        pending.shift();
        yield frame(
            1,
            `Inserted ${value} – the heap holds ${levelOrder(root).length} value(s).`,
            new Map(),
            { value },
        );
        step += 1;
    }

    // Phase 2: extract the minimum until empty.
    while (root) {
        const minimum = root.value;
        root = yield* mergeFrames(root.left, root.right);
        output.push(minimum);
        yield frame(
            5,
            `Extracted the minimum ${minimum} – output grows to ${output.length}.`,
            new Map<number, EntityState>(
                output.map((_, index) => [index, "sorted" as EntityState]),
            ),
        );
        step += 1;
    }

    // Line 6: the output is sorted.
    yield frame(
        6,
        `Done: ${output.join(", ")} is sorted after ${comparisons} comparisons and ${swaps} child swaps.`,
        new Map<number, EntityState>(output.map((_, index) => [index, "sorted" as EntityState])),
    );
}

/** The Leftist Heap Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Merge two heaps by walking down their right spines, always keeping the smaller root. On the way back, make sure the left subtree is at least as tall as the right by swapping when it is not, and record the new rank. The short right spine keeps every merge logarithmic.",
        invariants: [
            "Every parent is no larger than either child.",
            "For every node, rank(left) ≥ rank(right).",
            "The rank of a node equals rank(right) + 1 after the fix-up.",
        ],
        correctness:
            "The merge keeps the smaller root, so the heap property holds at the root, and recursing on its right child with the other heap preserves it below. Swapping children does not change the heap property because both subtrees were already heaps. Induction on the spine length proves the merge returns a valid leftist heap.",
        complexityRationale:
            "The rank invariant forces the right spine to be at most O(log n) long, since a tree of rank r has at least 2^r nodes. Each merge therefore touches O(log n) nodes. Sorting performs O(n) merges, giving O(n log n) worst-case time. The heap stores one node per value, so space is O(n).",
        uses: [
            "Meldable priority queues",
            "Teaching worst-case (not amortized) heap merging",
            "Functional data structures where merging replaces mutation",
        ],
        references: [
            "Crane, Linear lists and priority queues as balanced binary trees, 1972",
            "Okasaki, Purely Functional Data Structures, Chapter 3",
        ],
        workedExample:
            "Merge heaps [2 → 5] and [3 → 7]. The smaller root 2 stays; merge its right child 5 with [3 → 7] → root 3 with children 5, 7. Back at 2, the right subtree has rank 2 while the left is empty, so swap: 2's left becomes the 3-tree and the right becomes empty. The final heap is 2 with a rank-2 left child.",
    },
    id: "leftist-heap-sort",
    name: "Leftist Heap Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [5, 2, 4, 1, 3, 0],
    visualType: "array",
    run,
    pseudocode: [
        "start: heap ← empty; output ← empty",
        "for each value v: heap ← merge(heap, node(v))",
        "merge(a, b): if either heap is empty, return the other; compare the two roots",
        "keep the smaller root; merge its right child with the other heap",
        "if rank(left) < rank(right): swap children; rank ← rank(right) + 1",
        "extract: append the root to output; heap ← merge(left, right); repeat until empty",
        "done: output is sorted",
    ],
};

export default module;
