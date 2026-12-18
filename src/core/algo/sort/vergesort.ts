/**
 * vergesort.ts – Vergesort (adaptive runs + quicksort fallback)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Vergesort is a hybrid that first looks for a long monotone run at the front
 * of the range. An ascending run is kept; a descending run is reversed. If the
 * run is long enough, the remainder is sorted recursively and the two pieces
 * are merged. If no long run exists, the range is partitioned around a pivot
 * and both sides are sorted like quicksort. Tiny ranges finish with insertion
 * sort. This makes the algorithm linear on already ordered data while keeping
 * quicksort's average behavior on scrambled input.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) average, O(n) on run-rich input, O(n²) worst case
 *   Space: O(log n) average recursion stack, O(n) worst case
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Elements being compared are YELLOW (comparing).
 *   - A reversed run or a partition swap flashes RED (swapped).
 *   - The pivot is GOLD (pivot).
 *   - Merged and final regions are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable in general (the quicksort fallback is not stable).
 *   - Adaptive: run-rich input is handled in linear time.
 *   - Deterministic: the pivot is always the last element of the range.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Ranges at most this long are finished with insertion sort. */
const SMALL_RANGE = 8;

/** A run must reach this length before the merge branch is taken. */
const MIN_RUN = 4;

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
 * The Vergesort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 1, 2, 3, 9, 4, 8, 6, 7, 0];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    let merges = 0;

    /** Yield one frame and advance the step counter. */
    function* emit(
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): Generator<VisualFrame, void, unknown> {
        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { comparisons, swaps, merges },
        };
        step += 1;
    }

    // Frame 0: the untouched input.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array – vergesort will look for a long run first.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, swaps, merges },
    };
    step += 1;

    /** Swap two positions and show the result. */
    function* swap(
        i: number,
        j: number,
        description: string,
        line: number,
    ): Generator<VisualFrame, void, unknown> {
        const left = arr[i] as number;
        const right = arr[j] as number;
        arr[i] = right;
        arr[j] = left;
        swaps += 1;
        const states = new Map<number, EntityState>([
            [i, "swapped"],
            [j, "swapped"],
        ]);
        yield* emit(states, description, line);
    }

    /** Plain insertion sort over [lo, hi). */
    function* insertionSort(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        for (let i = lo + 1; i < hi; i += 1) {
            const key = arr[i] as number;
            let j = i - 1;
            while (j >= lo) {
                comparisons += 1;
                const left = arr[j] as number;
                const states = new Map<number, EntityState>([
                    [j, "comparing"],
                    [j + 1, "comparing"],
                ]);
                yield* emit(states, `Insertion sort: compare ${left} with ${key}.`, 3);
                if (left <= key) {
                    break;
                }
                arr[j + 1] = left;
                swaps += 1;
                const shiftStates = new Map<number, EntityState>([
                    [j, "swapped"],
                    [j + 1, "swapped"],
                ]);
                yield* emit(shiftStates, `Insertion sort: shift ${left} right.`, 1);
                j -= 1;
            }
            arr[j + 1] = key;
        }
    }

    /** Merge the sorted runs [lo, mid) and [mid, hi). */
    function* merge(lo: number, mid: number, hi: number): Generator<VisualFrame, void, unknown> {
        const left = arr.slice(lo, mid);
        const right = arr.slice(mid, hi);
        let i = 0;
        let j = 0;
        let k = lo;

        while (i < left.length && j < right.length) {
            comparisons += 1;
            const leftValue = left[i] as number;
            const rightValue = right[j] as number;
            const compareStates = new Map<number, EntityState>([[k, "comparing"]]);
            yield* emit(compareStates, `Merge: compare ${leftValue} and ${rightValue}.`, 4);

            if (leftValue <= rightValue) {
                arr[k] = leftValue;
                i += 1;
            } else {
                arr[k] = rightValue;
                j += 1;
            }
            swaps += 1;
            const writeStates = new Map<number, EntityState>([[k, "swapped"]]);
            yield* emit(writeStates, `Merge: write ${arr[k]} at position ${k}.`, 6);
            k += 1;
        }

        while (i < left.length) {
            arr[k] = left[i] as number;
            swaps += 1;
            const states = new Map<number, EntityState>([[k, "swapped"]]);
            yield* emit(states, `Merge: flush ${arr[k]} at position ${k}.`, 5);
            i += 1;
            k += 1;
        }
        while (j < right.length) {
            arr[k] = right[j] as number;
            swaps += 1;
            const states = new Map<number, EntityState>([[k, "swapped"]]);
            yield* emit(states, `Merge: flush ${arr[k]} at position ${k}.`, 5);
            j += 1;
            k += 1;
        }
        merges += 1;
    }

    /** Lomuto partition of [lo, hi); returns the pivot's final index. */
    function* partition(lo: number, hi: number): Generator<VisualFrame, number, unknown> {
        const pivot = arr[hi - 1] as number;
        let i = lo;

        for (let j = lo; j < hi - 1; j += 1) {
            comparisons += 1;
            const states = new Map<number, EntityState>([
                [j, "comparing"],
                [hi - 1, "pivot"],
            ]);
            yield* emit(states, `Partition: compare ${arr[j]} with pivot ${pivot}.`, 6);

            if ((arr[j] as number) < pivot) {
                if (i !== j) {
                    yield* swap(i, j, `Partition: move ${arr[j]} into the left side.`, 6);
                }
                i += 1;
            }
        }

        if (i !== hi - 1) {
            yield* swap(i, hi - 1, `Partition: place pivot ${pivot} at index ${i}.`, 6);
        }
        return i;
    }

    /** Recursively sort [lo, hi) with the run-aware hybrid. */
    function* sort(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (hi - lo <= 1) {
            return;
        }
        if (hi - lo <= SMALL_RANGE) {
            yield* insertionSort(lo, hi);
            return;
        }

        // Look for a monotone run starting at lo.
        let end = lo + 1;
        if ((arr[lo] as number) <= (arr[lo + 1] as number)) {
            while (end < hi && (arr[end] as number) >= (arr[end - 1] as number)) {
                end += 1;
            }
        } else {
            while (end < hi && (arr[end] as number) <= (arr[end - 1] as number)) {
                end += 1;
            }
            // Reverse the descending run so it becomes ascending.
            let a = lo;
            let b = end - 1;
            while (a < b) {
                yield* swap(a, b, "Reverse a descending run.", 3);
                a += 1;
                b -= 1;
            }
        }

        const runLength = end - lo;
        if (runLength >= MIN_RUN) {
            const runStates = new Map<number, EntityState>();
            for (let k = lo; k < end; k += 1) {
                runStates.set(k, "highlight");
            }
            yield* emit(
                runStates,
                `Found a run of length ${runLength} – sorting the remainder.`,
                2,
            );

            yield* sort(end, hi);
            if (end < hi) {
                yield* merge(lo, end, hi);
            }
        } else {
            // No useful run: fall back to a quicksort partition.
            const pivotIndex = yield* partition(lo, hi);
            yield* sort(lo, pivotIndex);
            yield* sort(pivotIndex + 1, hi);
        }
    }

    yield* sort(0, n);

    // Final frame: everything is sorted.
    const sortedStates = new Map<number, EntityState>();
    arr.forEach((_, index) => sortedStates.set(index, "sorted"));
    yield {
        stepNumber: step,
        entities: makeBars(arr, sortedStates),
        edges: [],
        description: `Array sorted with ${comparisons} comparisons, ${swaps} writes and ${merges} merges.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { comparisons, swaps, merges, values: [...arr] },
    };
}

/** The Vergesort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "vergesort",
    name: "Vergesort",
    category: "sorting",
    complexity: { time: "O(n log n) average, O(n) best, O(n²) worst", space: "O(log n) average" },
    // Starts with an ascending run, then scrambles, to exercise both branches.
    defaultInput: [1, 2, 3, 10, 9, 4, 8, 6, 7, 0],
    visualType: "array",
    run,
    pseudocode: [
        "start: sort the whole array",
        "if the range is tiny: finish it with insertion sort",
        "scan from the left for a monotone run",
        "reverse a descending run",
        "if the run is long enough: sort the rest, then merge",
        "merge two sorted neighboring runs into one",
        "otherwise: partition around a pivot (quicksort fallback); sort both sides of the pivot",
        "done: the array is sorted",
    ],
    education: {
        intuition:
            "Real data often arrives in long ordered stretches. Vergesort checks the front of the range for such a stretch, keeps it (reversing it if it was descending), and only sorts the messy remainder before merging the two. When no stretch is found, it behaves like quicksort.",
        invariants: [
            "Every recursive call receives a range and returns it sorted.",
            "The detected run is sorted ascending after the optional reversal.",
            "After merging, the union of the run and the sorted remainder is sorted.",
        ],
        correctness:
            "Insertion sort is correct on small ranges. A detected run is already sorted or becomes sorted after reversal. The remainder is sorted by induction, and merging two sorted neighbors gives a sorted range. In the fallback branch, the pivot is in its final position and both sides are sorted by induction.",
        complexityRationale:
            "Run detection and reversal are linear. If runs dominate, each element is scanned and merged a constant number of times, giving O(n). Otherwise the quicksort recursion has the usual O(n log n) average and O(n²) worst case. The recursion stack is O(log n) on average.",
        uses: [
            "Sorting partially ordered streams",
            "Adaptive library sorts that must also handle random data",
            "Teaching how run detection combines with divide and conquer",
        ],
        references: [
            "Bender, Farach-Colton, Mosteiro, Anti-penalty sorting (2004)",
            "Knuth, The Art of Computer Programming, Vol. 3, Sorting and Searching",
        ],
        workedExample:
            "Input [1, 2, 3, 9, 4, 0]. The ascending run [1, 2, 3, 9] is detected. The remainder [4, 0] is sorted to [0, 4], then merged with the run to give [0, 1, 2, 3, 4, 9].",
    },
};

export default module;
