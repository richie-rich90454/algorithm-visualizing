/**
 * peek-sort.ts - Peek Sort
 *
 * A top-down adaptive merge sort. For a segment it looks at the midpoint,
 * extends the maximal monotone run that contains it in both directions, and
 * reverses the run when it was descending. The parts left and right of the run
 * are sorted recursively and merged back in two steps. Because the run is
 * detected before recursing, already ordered stretches are never split, which
 * is what makes the sort adaptive to existing runs.
 *
 * Time O(n log n) worst case, O(n) on sorted input, space O(n), stable.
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
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 2, 8, 1, 9, 4, 7, 3, 6];
    const n = arr.length;
    let step = 0;
    let comparisons = 0;
    let moves = 0;
    let merges = 0;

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
        meta: { comparisons, moves, merges, ...extra },
    });

    function* merge(
        lo: number,
        mid: number,
        hi: number,
        line: number,
    ): Generator<VisualFrame, void, unknown> {
        const left = arr.slice(lo, mid);
        const right = arr.slice(mid, hi);
        let i = 0;
        let j = 0;
        let k = lo;
        while (i < left.length && j < right.length) {
            comparisons += 1;
            if ((left[i] as number) <= (right[j] as number)) {
                arr[k] = left[i] as number;
                i += 1;
            } else {
                arr[k] = right[j] as number;
                j += 1;
            }
            moves += 1;
            yield frame(
                new Map<number, EntityState>([[k, "swapped"]]),
                `Merge: write ${arr[k]} at slot ${k}.`,
                line,
                {
                    lo,
                    mid,
                    hi,
                },
            );
            step += 1;
            k += 1;
        }
        while (i < left.length) {
            arr[k] = left[i] as number;
            i += 1;
            moves += 1;
            yield frame(
                new Map<number, EntityState>([[k, "swapped"]]),
                `Merge: drain left value ${arr[k]} to slot ${k}.`,
                line,
                {
                    lo,
                    mid,
                    hi,
                },
            );
            step += 1;
            k += 1;
        }
        while (j < right.length) {
            arr[k] = right[j] as number;
            j += 1;
            moves += 1;
            yield frame(
                new Map<number, EntityState>([[k, "swapped"]]),
                `Merge: drain right value ${arr[k]} to slot ${k}.`,
                line,
                {
                    lo,
                    mid,
                    hi,
                },
            );
            step += 1;
            k += 1;
        }
        merges += 1;
    }

    function* peekSort(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (hi - lo <= 1) {
            yield frame(
                new Map(),
                `Segment [${lo}, ${hi}) has at most one value and is sorted.`,
                1,
                { lo, hi },
            );
            step += 1;
            return;
        }
        const mid = (lo + hi) >> 1;
        let runLo = mid;
        let runHi = mid + 1;
        const ascending = runHi >= hi || (arr[mid] as number) <= (arr[runHi] as number);
        if (ascending) {
            while (runLo > lo) {
                comparisons += 1;
                if ((arr[runLo - 1] as number) > (arr[runLo] as number)) {
                    break;
                }
                runLo -= 1;
            }
            while (runHi < hi) {
                comparisons += 1;
                if ((arr[runHi - 1] as number) > (arr[runHi] as number)) {
                    break;
                }
                runHi += 1;
            }
        } else {
            while (runLo > lo) {
                comparisons += 1;
                if ((arr[runLo - 1] as number) <= (arr[runLo] as number)) {
                    break;
                }
                runLo -= 1;
            }
            while (runHi < hi) {
                comparisons += 1;
                if ((arr[runHi - 1] as number) <= (arr[runHi] as number)) {
                    break;
                }
                runHi += 1;
            }
        }
        yield frame(
            new Map<number, EntityState>(
                Array.from({ length: runHi - runLo }, (_, offset) => [runLo + offset, "highlight"]),
            ),
            `Peek around midpoint ${mid}: the ${ascending ? "ascending" : "descending"} run spans [${runLo}, ${runHi}).`,
            2,
            { lo, hi, mid, runLo, runHi },
        );
        step += 1;

        if (!ascending) {
            for (let a = runLo, b = runHi - 1; a < b; a += 1, b -= 1) {
                const t = arr[a] as number;
                arr[a] = arr[b] as number;
                arr[b] = t;
                moves += 2;
            }
            yield frame(
                new Map<number, EntityState>(
                    Array.from({ length: runHi - runLo }, (_, offset) => [
                        runLo + offset,
                        "swapped",
                    ]),
                ),
                `Reverse the descending run into [${runLo}, ${runHi}).`,
                3,
                { lo, hi, mid, runLo, runHi },
            );
            step += 1;
        }

        if (runLo > lo) {
            yield frame(new Map(), `Sort the left part [${lo}, ${runLo}) before merging.`, 4, {
                lo,
                hi,
                runLo,
            });
            step += 1;
            yield* peekSort(lo, runLo);
        }
        if (runHi < hi) {
            yield frame(new Map(), `Sort the right part [${runHi}, ${hi}) before merging.`, 5, {
                hi,
                runHi,
            });
            step += 1;
            yield* peekSort(runHi, hi);
        }
        if (runLo > lo) {
            yield frame(
                new Map(),
                `Merge the left part [${lo}, ${runLo}) with the run [${runLo}, ${runHi}).`,
                6,
                {
                    lo,
                    runLo,
                    runHi,
                },
            );
            step += 1;
            yield* merge(lo, runLo, runHi, 6);
        }
        if (runHi < hi) {
            yield frame(
                new Map(),
                `Merge [${lo}, ${runHi}) with the right part [${runHi}, ${hi}).`,
                7,
                { lo, runHi, hi },
            );
            step += 1;
            yield* merge(lo, runHi, hi, 7);
        }
    }

    yield frame(new Map(), "Peek sort: start with the whole array as one segment.", 0);
    step += 1;
    yield* peekSort(0, n);
    const done = new Map<number, EntityState>(
        arr.map((_, index) => [index, "sorted"] as [number, EntityState]),
    );
    yield frame(
        done,
        `Sorted ${n} values with ${comparisons} comparisons, ${moves} writes, and ${merges} merges.`,
        8,
    );
}

const module: AlgorithmModule = {
    id: "peek-sort",
    name: "Peek Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [5, 2, 8, 1, 9, 4, 7, 3, 6],
    visualType: "array",
    run,
    pseudocode: [
        "start with the segment [lo, hi)",
        "a segment with at most one element is already sorted",
        "locate the run containing the midpoint, extending it both ways",
        "if the run is descending, reverse it",
        "recursively sort the part left of the run",
        "recursively sort the part right of the run",
        "merge the left part with the run",
        "merge the result with the right part",
        "done: the whole array is sorted",
    ],
    education: {
        intuition:
            "Real data usually contains long stretches that are already ordered. Peek sort finds the run around the midpoint of a segment before doing any recursion, so an ordered stretch is recognized once instead of being split and merged back together. Descending runs are reversed and count as ordered too. The remaining left and right parts are sorted and merged, which is ordinary merge sort on a smaller problem.",
        invariants: [
            "Before merging, [lo, runLo), [runLo, runHi), and [runHi, hi) are each sorted.",
            "A run is maximal in its direction: its neighbors either do not exist or break the monotone order.",
            "The reversal of a strictly descending run produces an ascending run with the same elements.",
            "Every recursive call receives a strict subrange, so the recursion terminates.",
        ],
        correctness:
            "The run containing the midpoint is a sorted ascending sequence after a possible reversal. The left and right parts are sorted recursively, and each is disjoint from the run. Merging two adjacent sorted ranges produces one sorted range, so the first merge makes [lo, runHi) sorted and the second makes [lo, hi) sorted. In the case where the run already spans the whole segment, the segment is sorted and nothing else is done. By induction on the segment length, every call returns its segment sorted.",
        complexityRationale:
            "The recursion tree has depth O(log n) because each call splits at the midpoint, and each level performs O(n) merge work, giving O(n log n) comparisons and writes in the worst case. Run detection skips already ordered stretches, so sorted input needs only O(n) work. The merge buffers hold at most the segment length, and the recursion stack is O(log n), so space is O(n).",
        uses: [
            "Adaptive sorting of partially ordered data",
            "Teaching how run detection interacts with a merge tree",
            "A stable alternative to Timsort-style bottom-up merge policies",
        ],
        references: [
            "Munro and Wild, Nearly-Optimal Mergesorts: Fast, Practical Sorting Methods That Optimally Adapt to Existing Runs, European Symposium on Algorithms, 2018",
            "Knuth, The Art of Computer Programming, Volume 3, Section 5.2.4",
        ],
        workedExample:
            "For [3, 1, 2] with midpoint 1, the run containing 1 extends right to [1, 2] and stops at the 3 on the left. The left part [3] is a singleton, and merging it with [1, 2] gives [1, 2, 3]. For [2, 3, 1] the midpoint run [3, 1] is descending, so it is reversed to [1, 3]; merging the left singleton 2 then gives [1, 2, 3].",
    },
};

export default module;
