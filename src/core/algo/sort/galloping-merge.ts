/**
 * galloping-merge.ts – Galloping Merge
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Galloping merge is a merge sort whose merge step adapts to long winning
 * streaks. In an ordinary merge the next output value comes from whichever run
 * has the smaller front, one element at a time. When one run keeps winning,
 * galloping merge instead searches the other run exponentially and then
 * binary-searches the bracket for the last element that still wins, copying
 * the whole block at once. On inputs made of long sorted runs this turns many
 * single comparisons into a handful of probes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) worst case; close to O(n) when the input is a few runs
 *   Space: O(n) for the merge buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two run fronts being compared are YELLOW (comparing).
 *   - The range covered by the current gallop is PINK (highlight).
 *   - Values copied into place flash RED (swapped).
 *   - A completed pass is drawn GREEN (sorted) at its run boundaries.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: on ties the left run is copied first.
 *   - The gallop never changes the result, only how many probes it takes.
 *   - It is the merge strategy behind Timsort's run merging.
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
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [9, 2, 7, 4, 11, 1, 8, 3, 10, 5, 6];

    let step = 0;
    let comparisons = 0;
    let blocks = 0;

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
        meta: { comparisons, blocks },
    });

    const markPair = (i: number, j: number): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        if (i >= 0 && i < arr.length) {
            states.set(i, "comparing");
        }
        if (j >= 0 && j < arr.length && j !== i) {
            states.set(j, "comparing");
        }
        return states;
    };

    yield frame(new Map(), "Initial array – every element starts as a one-element run.", 0);
    step += 1;

    if (arr.length === 0) {
        yield frame(new Map(), "Empty array – nothing to merge.", 6);
        return;
    }

    const temp: number[] = new Array(arr.length);

    function* merge(lo: number, mid: number, hi: number): Generator<VisualFrame, void, unknown> {
        for (let t = lo; t < hi; t += 1) {
            temp[t] = arr[t] as number;
        }
        let i = lo;
        let j = mid;
        let k = lo;

        yield frame(markPair(i, j), `Merging runs [${lo}, ${mid}) and [${mid}, ${hi}).`, 1);
        step += 1;

        while (i < mid && j < hi) {
            const a = temp[i] as number;
            const b = temp[j] as number;
            comparisons += 1;
            yield frame(markPair(i, j), `Compare ${a} and ${b}.`, 1);
            step += 1;

            const leftWins = a <= b;
            let offset = 1;
            if (leftWins) {
                while (i + offset < mid && (temp[i + offset] as number) <= b) {
                    offset <<= 1;
                }
            } else {
                while (j + offset < hi && (temp[j + offset] as number) < a) {
                    offset <<= 1;
                }
            }
            yield frame(markPair(i, j), `Exponential search widened the bracket to ${offset}.`, 2);
            step += 1;

            const lowIdx = leftWins ? i + (offset >> 1) : j + (offset >> 1);
            const highIdx = leftWins ? Math.min(i + offset, mid - 1) : Math.min(j + offset, hi - 1);

            let last = lowIdx;
            let low = lowIdx;
            let high = highIdx;
            while (low <= high) {
                const m = (low + high) >> 1;
                const v = temp[m] as number;
                const stillWins = leftWins ? v <= b : v < a;
                if (stillWins) {
                    last = m;
                    low = m + 1;
                } else {
                    high = m - 1;
                }
            }
            yield frame(markPair(i, j), `Binary search settled the block end at ${last}.`, 2);
            step += 1;

            const start = leftWins ? i : j;
            for (let t = start; t <= last; t += 1) {
                arr[k] = temp[t] as number;
                yield frame(new Map([[k, "swapped"]]), `Copy ${arr[k]} to position ${k}.`, 3);
                step += 1;
                k += 1;
            }
            blocks += 1;
            if (leftWins) {
                i = last + 1;
            } else {
                j = last + 1;
            }
        }

        while (i < mid) {
            arr[k] = temp[i] as number;
            yield frame(new Map([[k, "swapped"]]), `Copy left tail ${arr[k]} to position ${k}.`, 3);
            step += 1;
            i += 1;
            k += 1;
        }
        while (j < hi) {
            arr[k] = temp[j] as number;
            yield frame(
                new Map([[k, "swapped"]]),
                `Copy right tail ${arr[k]} to position ${k}.`,
                3,
            );
            step += 1;
            j += 1;
            k += 1;
        }
    }

    for (let width = 1; width < arr.length; width *= 2) {
        for (let lo = 0; lo < arr.length; lo += 2 * width) {
            const mid = Math.min(lo + width, arr.length);
            const hi = Math.min(lo + 2 * width, arr.length);
            if (mid < hi) {
                yield* merge(lo, mid, hi);
            }
        }
        const passStates = new Map<number, EntityState>();
        for (let t = 0; t < arr.length; t += 1) {
            passStates.set(t, "sorted");
        }
        yield frame(
            passStates,
            `Pass complete – runs of length ${Math.min(2 * width, arr.length)} are sorted.`,
            4,
        );
        step += 1;
    }

    const sortedStates = new Map<number, EntityState>();
    for (let t = 0; t < arr.length; t += 1) {
        sortedStates.set(t, "sorted");
    }
    yield frame(
        sortedStates,
        `Done: sorted in ${comparisons} comparisons with ${blocks} galloped block copies.`,
        4,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Merging two sorted runs normally advances one element at a time. If one run wins many comparisons in a row, the other run's next values must all be larger, so we can find the end of the winning streak with exponential search and then binary search instead of comparing each element. The whole winning block is then copied in one go.",
        invariants: [
            "The prefix already written is the smallest values of the two runs, in stable order.",
            "Everything left in both runs is at least as large as the last value written.",
            "The gallop bracket [low, high] always contains the last winning index.",
        ],
        correctness:
            "Within a merge the output is built in nondecreasing order: a left block is copied only while its values are at most the right front, and a right block only while its values are strictly less than the left front. Ties favor the left run, so equal values keep their original order. The exponential bracket doubles until a losing index is seen, and the binary search then finds the last winning index inside it, so the copied block is exactly the maximal winning prefix.",
        complexityRationale:
            "Each merge still touches every element once, so a level of the bottom-up merge sort costs O(n) and there are O(log n) levels, for O(n log n) worst-case time. A gallop costs O(log k) probes to copy k elements, which helps most when runs are long. The buffer holds one copy of the array, so space is O(n).",
        uses: [
            "Merging runs in Timsort and other adaptive merge sorts",
            "Combining large sorted files that interleave unevenly",
            "Merging inverted indexes where one posting list is much shorter",
        ],
        references: [
            "Peters, Timsort description, Python source, 2002",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.4",
            "CLRS, Introduction to Algorithms, Chapter 2 (merging)",
        ],
        workedExample:
            "Merge [1, 4, 7, 9] with [2, 3, 5, 8]. The left front 1 beats 2, so gallop the left run while values are ≤ 2: only 1 qualifies, copy it. Now 4 beats 2, gallop the right run while values < 4: 2 and 3 qualify, copy both. The merge continues with [4, 7, 9] and [5, 8], reaching [1, 2, 3, 4, 5, 7, 8, 9].",
    },
    id: "galloping-merge",
    name: "Galloping Merge",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [9, 2, 7, 4, 11, 1, 8, 3, 10, 5, 6],
    visualType: "array",
    run,
    pseudocode: [
        "start: treat the array as n runs of length 1",
        "for each adjacent pair of runs: merge them by comparing the front values",
        "while one side keeps winning, grow the search bracket exponentially, then binary search it for the last winning element",
        "copy the winning block into place, then any remaining tail",
        "double the run length; done when a single run remains",
    ],
};

export default module;
