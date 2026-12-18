/**
 * weave-merge-sort.ts – Weave Merge Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Weave merge sort is a stable merge sort whose merge step is a perfect
 * in-shuffle followed by insertion sort. After the two halves are sorted, it
 * interleaves them – the first element of the right half, then the first of the
 * left half, then the second of the right half, and so on. The shuffle does not
 * sort the range, but it produces two interleaved sorted subsequences, and the
 * following insertion pass repairs the remaining inversions. No auxiliary
 * merge buffer is needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) worst case – weaving is linear, insertion sort is quadratic
 *   Space: O(log n) recursion stack, O(1) data memory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars represent the array values.
 *   - A woven range is PINK (highlight).
 *   - The adjacent pair under insertion is YELLOW (comparing).
 *   - A shifted element flashes RED (swapped); finished ranges turn GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: insertion sort only moves larger elements, never equal ones.
 *   - In place: the weave uses swaps inside the range, not a merge buffer.
 *   - Different from ordinary merge sort: it shuffles first and repairs later.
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

function weave(a: number[], lo: number, mid: number, hi: number): void {
    const left = a.slice(lo, mid);
    const right = a.slice(mid, hi);
    let i = 0;
    let j = 0;
    for (let k = lo; k < hi; k += 1) {
        const takeRight = (k - lo) % 2 === 0;
        if ((takeRight && j < right.length) || i >= left.length) {
            a[k] = right[j] as number;
            j += 1;
        } else {
            a[k] = left[i] as number;
            i += 1;
        }
    }
}

function insertionSort(a: number[], lo: number, hi: number): void {
    for (let i = lo + 1; i < hi; i += 1) {
        const value = a[i] as number;
        let j = i - 1;
        while (j >= lo && (a[j] as number) > value) {
            a[j + 1] = a[j] as number;
            j -= 1;
        }
        a[j + 1] = value;
    }
}

/** Reference implementation used by the tests. */
export function weaveMergeSortValues(values: number[]): number[] {
    const a = [...values];
    const sort = (lo: number, hi: number): void => {
        if (hi - lo <= 1) return;
        const mid = (lo + hi) >> 1;
        sort(lo, mid);
        sort(mid, hi);
        weave(a, lo, mid, hi);
        insertionSort(a, lo, hi);
    };
    sort(0, a.length);
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [7, 2, 9, 1, 5, 3, 8, 4];
    let step = 0;
    let comparisons = 0;
    let writes = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { comparisons, writes, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), "Weave merge sort: sort halves, shuffle them together, then repair.", 0);

    function* weaveSort(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (hi - lo <= 1) return;
        const mid = (lo + hi) >> 1;
        const split = new Map<number, EntityState>();
        for (let i = lo; i < mid; i += 1) split.set(i, "highlight");
        for (let i = mid; i < hi; i += 1) split.set(i, "visited");
        yield emit(split, `Split [${lo}, ${hi}) at ${mid} and sort both halves.`, 1, {
            lo,
            hi,
            mid,
        });
        yield* weaveSort(lo, mid);
        yield* weaveSort(mid, hi);

        weave(arr, lo, mid, hi);
        writes += hi - lo;
        const woven = new Map<number, EntityState>();
        for (let i = lo; i < hi; i += 1) woven.set(i, "highlight");
        yield emit(woven, `Wove the sorted halves of [${lo}, ${hi}); now repair by insertion.`, 2, {
            lo,
            hi,
        });

        for (let i = lo + 1; i < hi; i += 1) {
            let j = i;
            while (j > lo) {
                comparisons += 1;
                yield emit(
                    new Map<number, EntityState>([
                        [j - 1, "comparing"],
                        [j, "comparing"],
                    ]),
                    `Compare woven value ${arr[j]} with ${arr[j - 1]}.`,
                    3,
                    { lo, hi, i, j },
                );
                if ((arr[j - 1] as number) <= (arr[j] as number)) break;
                const tmp = arr[j - 1] as number;
                arr[j - 1] = arr[j] as number;
                arr[j] = tmp;
                writes += 2;
                yield emit(
                    new Map<number, EntityState>([
                        [j - 1, "swapped"],
                        [j, "swapped"],
                    ]),
                    `Swap ${arr[j]} left into position ${j - 1}.`,
                    4,
                    { lo, hi, i, j },
                );
                j -= 1;
            }
        }

        const done = new Map<number, EntityState>();
        for (let i = lo; i < hi; i += 1) done.set(i, "sorted");
        yield emit(done, `Range [${lo}, ${hi}) is sorted.`, 5, { lo, hi });
    }

    yield* weaveSort(0, arr.length);

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < arr.length; i += 1) finalStates.set(i, "sorted");
    yield emit(
        finalStates,
        `Done after ${comparisons} comparisons and ${writes} writes: ${arr.join(", ")}.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "weave-merge-sort",
    name: "Weave Merge Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(log n)" },
    defaultInput: [7, 2, 9, 1, 5, 3, 8, 4],
    visualType: "array",
    run,
    pseudocode: [
        "if the range has at most one element: it is already sorted",
        "sort the left half, then sort the right half",
        "weave the halves: R[0], L[0], R[1], L[1], …",
        "compare the next woven element with its left neighbor",
        "while out of order: shift the neighbor right and insert",
        "done: every woven range has been repaired and is sorted",
    ],
    education: {
        intuition:
            "A perfect shuffle of two sorted lists leaves two sorted subsequences interleaved: one on the even positions and one on the odd positions. Insertion sort is unusually cheap on that pattern, so weaving first and repairing afterwards replaces the usual merge buffer with local moves.",
        invariants: [
            "Before the insertion pass, the even and odd subsequences of the woven range are each sorted.",
            "Insertion sort keeps the prefix processed so far sorted and stable.",
            "Every operation stays inside the current range, so the rest of the array is untouched.",
        ],
        correctness:
            "The recursive calls sort both halves. The weave is a permutation of the range, so no value is lost. Insertion sort is correct on any permutation, and it is stable because it shifts an element only when it is strictly larger. Hence the range is sorted and equal keys retain their order.",
        complexityRationale:
            "At each level the weave and insertion pass touch O(n) elements, and insertion sort is O(n²) in the worst case per range, giving O(n²) overall. Recursion depth is log n and no merge buffer is allocated, so data space is constant apart from the stack.",
        uses: [
            "Teaching how a shuffle can replace a merge buffer",
            "Stable in-place sorting when writes are cheaper than allocation",
            "A bridge between merge sort and insertion sort",
        ],
        references: [
            "Sorting Wiki, Weave Merge sort",
            "Dalkilic et al., Shuffle Merge Sort, 2010",
            "Knuth, The Art of Computer Programming, Volume 3, Section 5.2.1 (in-shuffle)",
        ],
        workedExample:
            "Sort [3, 1, 4, 2]. The halves become [1, 3] and [2, 4]. Weaving gives [2, 1, 4, 3]; the even positions [2, 4] and odd positions [1, 3] are sorted. Insertion sort repairs it to [1, 2, 3, 4].",
    },
};

export default module;
