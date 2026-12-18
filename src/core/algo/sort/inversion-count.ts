/**
 * inversion-count.ts – Inversion Count (Merge Sort)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An inversion is a pair of positions i < j with A[i] > A[j] – a pair that is
 * out of order. Counting them tells you how far an array is from sorted, and
 * the minimum number of adjacent swaps needed to sort it. Merge sort counts
 * them for free: while merging two sorted halves, whenever a value from the
 * right half is placed before the remaining left values, each of those left
 * values forms exactly one inversion with it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – the ordinary merge sort recursion
 *   Space: O(n) – the temporary slices used by each merge
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The segment being split is PINK (highlight).
 *   - The two values being compared are YELLOW (comparing).
 *   - A value just written back flashes RED (swapped).
 *   - The finished array is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equal elements are never counted as an inversion (strict comparison).
 *   - The count equals the number of adjacent swaps needed to sort.
 *   - The same merge pass both sorts and counts, so it is essentially free.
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

/** Build a state map that marks every index in [lo, hi) with one state. */
function markRange(lo: number, hi: number, state: EntityState): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = lo; i < hi; i += 1) {
        states.set(i, state);
    }
    return states;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 2, 6, 1, 3, 4];

    let step = 0;
    let comparisons = 0;
    let inversions = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { comparisons, inversions },
    });

    yield frame(new Map(), "Starting the inversion count with merge sort.", 0);
    step += 1;

    function* countRange(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (hi - lo <= 1) {
            if (hi > lo) {
                yield frame(
                    new Map([[lo, "sorted"]]),
                    `One element at ${lo} – no inversions inside.`,
                    1,
                );
                step += 1;
            }
            return;
        }

        const mid = (lo + hi) >> 1;
        yield frame(markRange(lo, hi, "highlight"), `Splitting [${lo}, ${hi}) at ${mid}.`, 2);
        step += 1;

        yield frame(new Map(), "Counting inversions inside each half recursively.", 3);
        step += 1;
        yield* countRange(lo, mid);
        yield* countRange(mid, hi);

        const left = arr.slice(lo, mid);
        const right = arr.slice(mid, hi);
        let i = 0;
        let j = 0;
        let k = lo;

        while (i < left.length && j < right.length) {
            const a = left[i] as number;
            const b = right[j] as number;
            comparisons += 1;
            yield frame(new Map([[k, "comparing"]]), `Comparing ${a} and ${b}.`, 4);
            step += 1;

            if (b < a) {
                // Every remaining left value is larger than b: all are inversions.
                inversions += left.length - i;
                arr[k] = b;
                j += 1;
            } else {
                arr[k] = a;
                i += 1;
            }

            yield frame(
                new Map([[k, "swapped"]]),
                `Wrote ${arr[k]} at ${k}; inversions so far: ${inversions}.`,
                5,
            );
            step += 1;
            k += 1;
        }

        while (i < left.length) {
            arr[k] = left[i] as number;
            i += 1;
            yield frame(new Map([[k, "swapped"]]), `Copying left remainder ${arr[k]} to ${k}.`, 5);
            step += 1;
            k += 1;
        }

        while (j < right.length) {
            arr[k] = right[j] as number;
            j += 1;
            yield frame(new Map([[k, "swapped"]]), `Copying right remainder ${arr[k]} to ${k}.`, 5);
            step += 1;
            k += 1;
        }
    }

    yield* countRange(0, arr.length);

    const sortedStates = new Map<number, EntityState>();
    for (let i = 0; i < arr.length; i += 1) {
        sortedStates.set(i, "sorted");
    }
    yield frame(sortedStates, `Done: ${inversions} inversions in ${comparisons} comparisons.`, 6);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An inversion is any pair that appears out of order. Merge sort already compares elements from two sorted halves, so whenever the right half's front element wins, it must be smaller than every remaining left element. Counting those remaining elements gives the inversions involving this one value, with no extra work.",
        invariants: [
            "Each half is fully sorted before the merge begins.",
            "At the moment a right value is written, every remaining left value is strictly larger than it.",
            "The running total equals the number of inversions among the elements merged so far.",
        ],
        correctness:
            "Every inversion has exactly one endpoint written first during a merge. When the right value is written first, all still-unwritten left values are larger, so the inversion is counted once. When a left value is written first, it is no larger than the right front, so it forms no inversion with any remaining right value. The recursion covers every pair exactly once.",
        complexityRationale:
            "The recursion splits the array in half like ordinary merge sort, giving O(log n) levels with O(n) merge work per level, so the total is O(n log n). Each merge copies its two halves into temporary arrays, so the auxiliary space is O(n).",
        uses: [
            "Measuring how far a list is from sorted",
            "Counting adjacent swaps needed to sort a permutation",
            "Ranking and correlation statistics such as Kendall's tau",
            "Detecting near-sorted inputs before choosing an adaptive sort",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 2 (merge sort)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.2",
            "Kendall, A New Measure of Rank Correlation, Biometrika, 1938",
        ],
        workedExample:
            "For [2, 4, 1, 3] the inversions are (2,1), (4,1), (4,3): three. Merge sort splits into [2,4] and [1,3]. The right half's 1 is written before 2 and 4, adding two inversions; the right half's 3 is written before 4, adding one more. Total 3.",
    },
    id: "inversion-count",
    name: "Inversion Count",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [5, 2, 6, 1, 3, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start: copy the array, inversions ← 0",
        "if the segment has 0 or 1 elements: return, it holds no inversions",
        "split the segment into left and right halves",
        "count inversions inside the left half, then the right half",
        "merge the halves; when a right value wins, add the remaining left count",
        "write the next smallest value back into the segment",
        "done: every inversion was counted exactly once",
    ],
};

export default module;
