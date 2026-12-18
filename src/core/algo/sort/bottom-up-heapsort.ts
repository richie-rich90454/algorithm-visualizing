/**
 * bottom-up-heapsort.ts - Bottom-Up Heapsort
 *
 * Heapsort with Wegener's bottom-up sift-down. After the root is removed, the
 * hole walks from the root to a leaf while comparing only the two children at
 * each level to pick the larger one. The saved value is then climbed back up
 * and inserted where it belongs. Plain heapsort compares the saved value with
 * a child at every level on the way down, so this variant saves roughly half
 * of the comparisons whenever the value settles near the bottom.
 *
 * Time O(n log n), space O(1), not stable.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [9, 4, 7, 1, 8, 3, 6, 2, 5, 0];
    const n = arr.length;
    let step = 0;
    let comparisons = 0;
    let moves = 0;
    let extractions = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves, extractions, ...extra },
    });

    /** Bottom-up sift: choose the path down by comparing siblings only, then climb. */
    function* siftDown(root: number, end: number): Generator<VisualFrame, void, unknown> {
        const value = arr[root] as number;
        let hole = root;
        let child = 2 * hole + 1;
        while (child < end) {
            if (child + 1 < end) {
                comparisons += 1;
                if ((arr[child + 1] as number) > (arr[child] as number)) {
                    child += 1;
                }
            }
            arr[hole] = arr[child] as number;
            moves += 1;
            yield frame(
                new Map<number, EntityState>([
                    [hole, "swapped"],
                    [child, "highlight"],
                ]),
                `Descend from slot ${hole}: the larger child ${child} (${arr[hole]}) moves up.`,
                4,
                { root, hole, child },
            );
            step += 1;
            hole = child;
            child = 2 * hole + 1;
        }
        while (hole > root) {
            const parent = (hole - 1) >> 1;
            comparisons += 1;
            if ((arr[parent] as number) >= value) {
                yield frame(
                    new Map<number, EntityState>([
                        [hole, "highlight"],
                        [parent, "comparing"],
                    ]),
                    `Climb: parent ${arr[parent]} is not smaller than ${value}; stop at slot ${hole}.`,
                    4,
                    { root, hole, parent },
                );
                step += 1;
                break;
            }
            arr[hole] = arr[parent] as number;
            moves += 1;
            yield frame(
                new Map<number, EntityState>([
                    [hole, "swapped"],
                    [parent, "highlight"],
                ]),
                `Climb: shift parent ${arr[hole]} down to slot ${hole}.`,
                4,
                { root, hole, parent },
            );
            step += 1;
            hole = parent;
        }
        arr[hole] = value;
        yield frame(
            new Map<number, EntityState>([[hole, "highlight"]]),
            `Write the saved value ${value} into slot ${hole}.`,
            4,
            { root, hole },
        );
        step += 1;
    }

    yield frame(new Map(), "Bottom-up heapsort: no heap property yet; build a max-heap first.", 0, {
        n,
    });
    step += 1;

    for (let root = (n >> 1) - 1; root >= 0; root -= 1) {
        yield frame(
            new Map<number, EntityState>([[root, "highlight"]]),
            `Heapify: sift node ${root} down.`,
            1,
            {
                root,
            },
        );
        step += 1;
        yield* siftDown(root, n);
    }

    for (let end = n - 1; end > 0; end -= 1) {
        yield frame(
            new Map<number, EntityState>([
                [0, "highlight"],
                [end, "highlight"],
            ]),
            `Extraction: the root is the maximum of the remaining ${end + 1} values.`,
            2,
            { end },
        );
        step += 1;
        const max = arr[0] as number;
        arr[0] = arr[end] as number;
        arr[end] = max;
        extractions += 1;
        yield frame(
            new Map<number, EntityState>([
                [0, "swapped"],
                [end, "sorted"],
            ]),
            `Swap ${max} into its final slot ${end}.`,
            3,
            { end },
        );
        step += 1;
        yield* siftDown(0, end);
    }

    const done = new Map<number, EntityState>(
        arr.map((_, index) => [index, "sorted"] as [number, EntityState]),
    );
    yield frame(done, `Sorted ${n} values with ${comparisons} comparisons and ${moves} moves.`, 5);
}

const module: AlgorithmModule = {
    id: "bottom-up-heapsort",
    name: "Bottom-Up Heapsort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(1)" },
    defaultInput: [9, 4, 7, 1, 8, 3, 6, 2, 5, 0],
    visualType: "array",
    run,
    pseudocode: [
        "start from the array; no heap property holds yet",
        "for root ← ⌊n/2⌋-1 down to 0: sift root down to build a max-heap",
        "for end ← n-1 down to 1:",
        "  swap A[0] and A[end]; A[end] is final",
        "  descend to a leaf moving larger children up, climb while the saved value is smaller, then write it into the hole",
        "done: A is sorted in ascending order",
    ],
    education: {
        intuition:
            "A heap stores the maximum at the root, so repeatedly removing it and repairing the heap sorts the array. Repairing is the expensive part: a naive sift compares the replacement value with a child at every level. Bottom-up sifting instead picks the path to a leaf using only sibling comparisons, then inserts the value on the way back up, stopping as soon as an ancestor is large enough. Values that belong near the bottom cost almost nothing.",
        invariants: [
            "Before each extraction, A[0..end] satisfies the max-heap property.",
            "A[end+1..n-1] is sorted and holds the largest values of the array.",
            "The descent always follows the larger child, so the path is the unique heap path for the saved value.",
            "After the climb, the saved value is placed below an ancestor that is at least as large, and above children that are smaller.",
        ],
        correctness:
            "Heap construction makes A[0..n-1] a max-heap. Each extraction swaps the maximum to the end and shrinks the heap by one. Sifting restores the heap property: the descent finds the path a value would take if it were a leaf, and the climb inserts the saved value into that non-increasing path at the first ancestor that is at least as large. Every shifted ancestor is smaller than the saved value, so both children of the final hole are smaller too. After n-1 extractions the remaining heap has one element and the suffix is sorted, so the whole array is sorted.",
        complexityRationale:
            "Floyd's heap construction takes O(n) time. Each of the n-1 extractions costs O(log n): the descent performs at most one sibling comparison per level and the climb at most one value comparison per level. The total is O(n log n) comparisons and O(n log n) moves. Only a handful of indices and the saved value are stored, so auxiliary space is O(1).",
        uses: [
            "Priority-queue extraction when comparisons are costly",
            "Sorting with a strict memory budget and no recursion",
            "Teaching how a better sift reduces the comparison constant of heapsort",
        ],
        references: [
            "Wegener, Bottom-Up Heapsort, a New Variant Beating the Average Case of Heapsort, Theoretical Computer Science, 1993",
            "Knuth, The Art of Computer Programming, Volume 3, Section 5.2.3",
        ],
        workedExample:
            "For [2, 1] the heap is already valid. Extracting 2 swaps it with 1, giving [1, 2], then sifts the saved value 2 from the root: the single child 1 moves up, and the climb sees no ancestor smaller than 2, so 2 is written back at the root. The result is [1, 2].",
    },
};

export default module;
