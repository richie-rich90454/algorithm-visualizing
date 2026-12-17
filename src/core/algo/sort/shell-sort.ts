/**
 * shell-sort.ts – Shell Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Shell sort is an in-place, generalized insertion sort. Instead of comparing
 * only adjacent elements, it compares elements that are a fixed *gap* apart,
 * sorting the array into gap-sized interleaved subsequences. The gap shrinks
 * over a sequence of passes down to 1, at which point the final pass is a
 * plain insertion sort. Because the earlier wide-gap passes have already moved
 * elements most of the way home, the final insertion sort does very little
 * shifting – that is where the speedup over plain insertion sort comes from.
 *
 * This implementation uses the classic gap sequence n/2, n/4, …, 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) worst for the n/2-gap sequence; other gap sequences achieve
 *          O(n log² n) or better
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The gap currently in use is announced each pass.
 *   - Elements being compared across the gap are YELLOW (comparing).
 *   - Shifted elements flash RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable.
 *   - In place and adaptive: nearly-sorted input sorts fast.
 *   - The first sorting algorithm to break the O(n²) barrier for medium
 *     datasets (historically).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with placeholder positions.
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
 * The Shell Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const arr = Array.isArray(input) ? [...(input as number[])] : [23, 3, 41, 7, 11, 13, 17, 29];

    let step = 0;
    let comparisons = 0;
    let shifts = 0;

    const n = arr.length;

    // Frame 0: the untouched initial state.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array – shell sort will insert across ever-shrinking gaps.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, shifts },
    };
    step += 1;

    // Gap sequence: start at n/2 and halve until we reach 1.
    for (let gap = Math.floor(n / 2); gap > 0; gap = Math.floor(gap / 2)) {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: `Starting a pass with gap ${gap}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, shifts, gap },
        };
        step += 1;

        // For each gap-sorted subsequence, run an insertion-sort-like pass.
        for (let i = gap; i < n; i += 1) {
            const key = arr[i];
            if (key === undefined) {
                continue;
            }

            // Shift elements that are both key-gap apart and larger than key.
            let j = i;
            while (j - gap >= 0) {
                const left = arr[j - gap];
                if (left === undefined) {
                    break;
                }
                comparisons += 1;

                const cmpStates = new Map<number, EntityState>([
                    [j - gap, "comparing"],
                    [j, "highlight"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeBars(arr, cmpStates),
                    edges: [],
                    description: `Gap ${gap}: comparing ${key} with ${left}.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: { comparisons, shifts, gap },
                };
                step += 1;

                if (left <= key) {
                    break;
                }

                // Shift the larger element gap positions to the right.
                // Keep the key in the vacated slot so every frame stays a
                // true permutation of the input (the key is not lost mid-shift).
                arr[j] = left;
                arr[j - gap] = key;
                shifts += 1;

                const shiftStates = new Map<number, EntityState>([
                    [j, "swapped"],
                    [j - gap, "highlight"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeBars(arr, shiftStates),
                    edges: [],
                    description: `Gap ${gap}: shifting ${left} right by ${gap}.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { comparisons, shifts, gap },
                };
                step += 1;

                j -= gap;
            }

            // Insert the key into its home position for this subsequence.
            arr[j] = key;
        }
    }

    // Final frame: the entire array is green and fully sorted.
    const sortedStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield {
        stepNumber: step,
        entities: makeBars(arr, sortedStates),
        edges: [],
        description: `Array sorted with ${comparisons} comparisons and ${shifts} shifts.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, shifts },
    };
}

/** The Shell Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Shell sort generalizes insertion sort by comparing elements a gap apart. Wide gaps move elements toward their final region quickly; as the gap shrinks to 1 the last pass is an ordinary insertion sort on an almost sorted array, so it does little work.",
        invariants: [
            "After a gap pass, every gap-spaced subsequence is sorted.",
            "When the gap is 1, the whole array is sorted.",
        ],
        correctness:
            "Sorting each gap subsequence preserves the sortedness of previously processed larger-gap subsequences in the standard gapped-insertion argument; when the final gap-1 insertion pass completes, the entire array is sorted.",
        complexityRationale:
            "The halving gap sequence gives O(n^2) worst-case comparisons, though practical counts are much lower; other sequences have better proven bounds. Only the gap, index, and a temporary value are stored, O(1) space.",
        uses: [
            "Sorting medium arrays with simple code",
            "Embedded systems needing no recursion or buffer",
            "Teaching the gap-sequence idea behind faster sorts",
        ],
        references: [
            "Shell, A High-Speed Sorting Procedure, Communications of the ACM, 1959",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.1",
        ],
        workedExample:
            "For [23, 3, 41, 7, 11, 13, 17, 29] with gap 4, compare (23, 11), (3, 13), (41, 17), (7, 29); gap 2 and then gap 1 passes finish the array as [3, 7, 11, 13, 17, 23, 29, 41].",
    },
    id: "shell-sort",
    name: "Shell Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(1)" },
    // Scattered primes make the wide-gap passes easy to follow.
    defaultInput: [23, 3, 41, 7, 11, 13, 17, 29],
    visualType: "array",
    run,
    pseudocode: [
        "start with gap ← floor(n/2)",
        "begin a pass with the current gap",
        "pick key at i and compare across the gap; if left > key: shift it right by gap",
        "insert key, shrink gap, repeat until gap is 0",
        "done: array is fully sorted",
    ],
};

export default module;
