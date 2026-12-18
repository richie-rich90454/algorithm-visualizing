/**
 * bubble-sort.ts – Bubble Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bubble sort repeatedly walks the array, comparing each adjacent pair and
 * swapping them when the left element is larger than the right. After each
 * full pass, the largest remaining element has "bubbled up" to its final
 * position at the end of the unsorted region, so the pass length shrinks by
 * one each time. When a pass completes with no swaps, the array is sorted and
 * the algorithm stops early.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) worst/average, O(n) best (already sorted, with the early-exit)
 *   Space: O(1) auxiliary – in place, stable
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars represent the array values.
 *   - The pair currently being compared is painted YELLOW (comparing).
 *   - A pair that just swapped flashes RED (swapped).
 *   - The suffix that has settled into place is painted GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: equal elements keep their original relative order.
 *   - In place: only swaps neighboring elements, no extra array storage.
 *   - Best used for teaching; quadratic cost makes it impractical on large
 *     inputs, which is exactly why it is the perfect first algorithm to study.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * Each bar carries its value as both `label` (what the renderer prints) and
 * `value` (what the layout uses to scale its height). The optional `states`
 * map lets the caller override individual bars' colors per frame, defaulting
 * to `idle` for every bar.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with fresh placeholder positions.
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
 * The Bubble Sort generator.
 *
 * The generator is the contract with the step engine: each `yield` produces
 * one `VisualFrame`, and the engine drains the generator eagerly so every
 * frame exists before the first step is even played.
 *
 * The algorithm deliberately mutates a *deep copy* of the input array so the
 * module's `defaultInput` is never corrupted by repeated runs.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const arr = Array.isArray(input) ? [...(input as number[])] : [4, 2, 7, 1, 9, 3];

    let step = 0;
    let comparisons = 0;
    let swaps = 0;

    // Frame 0: the untouched initial state, every bar idle.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array – every element is untouched.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, swaps },
    };
    step += 1;

    const n = arr.length;

    // Outer loop: each pass bubbles the current largest value to the end of
    // the unsorted region. After i passes, the last i elements are final.
    for (let i = 0; i < n - 1; i += 1) {
        // Tracks whether this pass performed any swap. If it did not, the
        // array is fully sorted and we can stop early.
        let swappedAny = false;

        // Inner loop: walk the unsorted region comparing adjacent pairs.
        for (let j = 0; j < n - 1 - i; j += 1) {
            const left = arr[j];
            const right = arr[j + 1];
            if (left === undefined || right === undefined) {
                continue;
            }

            // Mark the pair under inspection as "comparing".
            const states = new Map<number, EntityState>([
                [j, "comparing"],
                [j + 1, "comparing"],
            ]);

            // Yield the comparison frame – the pair flashes yellow.
            yield {
                stepNumber: step,
                entities: makeBars(arr, states),
                edges: [],
                description: `Comparing ${left} and ${right}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { comparisons: ++comparisons, swaps },
            };
            step += 1;

            // Out-of-order neighbors get swapped; left is strictly greater.
            if (left > right) {
                // Swapping mutates the working copy of the array.
                arr[j] = right;
                arr[j + 1] = left;
                swappedAny = true;

                // After the swap, mark the moved elements as "swapped".
                const swapStates = new Map<number, EntityState>([
                    [j, "swapped"],
                    [j + 1, "swapped"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeBars(arr, swapStates),
                    edges: [],
                    description: `${left} and ${right} were out of order – swapping.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: { comparisons, swaps: ++swaps },
                };
                step += 1;
            }
        }

        // The element that bubbled to position n-1-i is now in its final spot.
        const passStates = new Map<number, EntityState>([[n - 1 - i, "sorted"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, passStates),
            edges: [],
            description: `Pass ${i + 1} complete – ${String(arr[n - 1 - i])} is now in place.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;

        // Early exit: a pass with zero swaps means the whole array is sorted.
        if (!swappedAny) {
            break;
        }
    }

    // Final frame: the entire array is green and fully sorted.
    const sortedStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield {
        stepNumber: step,
        entities: makeBars(arr, sortedStates),
        edges: [],
        description: `Array sorted in ${comparisons} comparisons and ${swaps} swaps.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, swaps },
    };
}

/** The Bubble Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Walk through the array from left to right and swap any neighboring pair that is out of order. One complete pass floats the largest remaining value to its final position, so repeat passes over a shrinking unsorted region until a pass makes no swaps.",
        invariants: [
            "After pass k, the last k positions hold the k largest values in sorted order.",
            "A pass with zero swaps means the array is already sorted.",
        ],
        correctness:
            "Each pass moves the maximum of the unsorted prefix to its right end by repeated adjacent swaps; no smaller value can pass it. After n-1 passes every position is fixed. The early exit is safe because a swap-free pass implies every adjacent pair is ordered, which implies the whole array is ordered.",
        complexityRationale:
            "Each pass scans up to n elements and compares neighbors, giving O(n^2) comparisons and swaps in the worst and average cases. No auxiliary storage is needed, so space is O(1). A sorted input finishes in one pass, O(n).",
        uses: [
            "Teaching the idea of local swaps and passes",
            "Detecting that a small list is already ordered",
            "A baseline for comparing more efficient sorts",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 2",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.2",
        ],
        workedExample:
            "Start [5, 1, 4, 2]. Pass 1: swap 5 and 1 -> [1, 5, 4, 2]; swap 5 and 4 -> [1, 4, 5, 2]; swap 5 and 2 -> [1, 4, 2, 5]. Pass 2: swap 4 and 2 -> [1, 2, 4, 5]. Pass 3 makes no swaps, so the array is sorted.",
    },
    id: "bubble-sort",
    name: "Bubble Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(1)" },
    // A deliberately small, unsorted array so every pass is visibly busy.
    defaultInput: [4, 2, 7, 1, 9, 3],
    visualType: "array",
    run,
    pseudocode: [
        "repeat for pass i ← 0 to n-2 (shrinking unsorted region)",
        "swapped ← false for this pass; for j ← 0 to n-2-i: compare A[j] and A[j+1]",
        "if A[j] > A[j+1]: swap them, swapped ← true",
        "largest of region settles at n-1-i (mark sorted)",
        "if no swap this pass: stop early — array is sorted; done: array is fully sorted",
    ],
};

export default module;
