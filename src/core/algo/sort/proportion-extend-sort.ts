/**
 * proportion-extend-sort.ts – Proportion Extend Sort (PESort)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * PESort keeps a sorted prefix S next to an unsorted remainder U and prevents
 * quicksort's bad splits by bounding |U| to a multiple of |S|. If U is too
 * large, it first sorts S plus a proportional slice of U, which grows S by a
 * fixed factor. Once the bound holds, it splits S at its median into L and R,
 * moves R to the far end, and partitions U around that median. The result is
 * two smaller problems, each again a sorted prefix followed by unsorted data.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) worst case for the proportion-bounded recursion
 *   Space: O(log n) recursion stack, in place otherwise
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sorted prefix S is GREEN (sorted).
 *   - The unsorted remainder U is GREY (idle).
 *   - The median pivot is PURPLE (pivot); R is PINK (highlight).
 *   - Elements exchanged during partitioning flash RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - In place: only swaps and a recursion stack are used.
 *   - The ratio bound is what prevents a grossly unbalanced partition.
 *   - With an unbounded U it degenerates to quicksort; with tiny U, to
 *     binary insertion sort.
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

function insertionSort(a: number[], lo: number, hi: number): number {
    let comparisons = 0;
    for (let i = lo + 1; i < hi; i += 1) {
        const value = a[i] as number;
        let j = i - 1;
        while (j >= lo) {
            comparisons += 1;
            if ((a[j] as number) <= value) break;
            a[j + 1] = a[j] as number;
            j -= 1;
        }
        a[j + 1] = value;
    }
    return comparisons;
}

function rotateLeft(a: number[], lo: number, mid: number, hi: number): void {
    const reverse = (l: number, h: number): void => {
        let i = l;
        let j = h - 1;
        while (i < j) {
            const t = a[i] as number;
            a[i] = a[j] as number;
            a[j] = t;
            i += 1;
            j -= 1;
        }
    };
    reverse(lo, mid);
    reverse(mid, hi);
    reverse(lo, hi);
}

const THRESHOLD = 16;
const INITIAL = 8;
const PROPORTION = 2;

/** Reference implementation used by the tests. */
export function proportionExtendSortValues(values: number[], proportion = PROPORTION): number[] {
    const a = [...values];
    const p = Math.max(1, Math.floor(proportion));
    const pes = (lo: number, hi: number, sortedLen: number): void => {
        if (hi - lo <= THRESHOLD) {
            insertionSort(a, lo, hi);
            return;
        }
        let s = sortedLen;
        while (hi - lo - s > p * p * s) {
            const extend = Math.min(p * s, hi - lo - s);
            pes(lo, lo + s + extend, s);
            s += extend;
        }
        if (s >= hi - lo) return;

        const pivot = a[lo + Math.floor((s - 1) / 2)] as number;
        const mid = lo + Math.floor(s / 2);
        const leftLen = mid - lo;
        const rightLen = lo + s - mid;
        if (hi - lo - s < rightLen) {
            insertionSort(a, lo, hi);
            return;
        }
        const rightStart = hi - rightLen;
        for (let t = 0; t < rightLen; t += 1) {
            const x = mid + t;
            const y = rightStart + t;
            const tmp = a[x] as number;
            a[x] = a[y] as number;
            a[y] = tmp;
        }

        let i = mid;
        let j = rightStart - 1;
        while (i <= j) {
            while (i <= j && (a[i] as number) < pivot) i += 1;
            while (i <= j && (a[j] as number) > pivot) j -= 1;
            if (i <= j) {
                const tmp = a[i] as number;
                a[i] = a[j] as number;
                a[j] = tmp;
                i += 1;
                j -= 1;
            }
        }
        rotateLeft(a, i, rightStart, hi);
        pes(lo, i, leftLen);
        pes(i, hi, rightLen);
    };

    if (a.length === 0) return a;
    const initial = Math.min(INITIAL, a.length);
    insertionSort(a, 0, initial);
    pes(0, a.length, initial);
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [17, 4, 12, 8, 2, 19, 6, 14, 1, 11, 9, 3, 16, 7, 13, 5, 18, 10, 15, 20];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;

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
            meta: { comparisons, swaps, proportion: PROPORTION, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), "PESort: maintain a sorted prefix S and an unsorted remainder U.", 0);

    function* pes(
        lo: number,
        hi: number,
        sortedLen: number,
    ): Generator<VisualFrame, void, unknown> {
        const length = hi - lo;
        if (length <= THRESHOLD) {
            comparisons += insertionSort(arr, lo, hi);
            const done = new Map<number, EntityState>();
            for (let i = lo; i < hi; i += 1) done.set(i, "sorted");
            yield emit(done, `Range [${lo}, ${hi}) is small; insertion sort finishes it.`, 2, {
                lo,
                hi,
            });
            return;
        }

        let s = sortedLen;
        while (length - s > PROPORTION * PROPORTION * s) {
            const extend = Math.min(PROPORTION * s, length - s);
            const prefixStates = new Map<number, EntityState>();
            for (let i = lo; i < lo + s; i += 1) prefixStates.set(i, "sorted");
            for (let i = lo + s; i < lo + s + extend; i += 1) prefixStates.set(i, "highlight");
            yield emit(
                prefixStates,
                `|U| is too large: sort S plus ${extend} more element(s) to grow S.`,
                1,
                { lo, hi, sorted: s, extend },
            );
            yield* pes(lo, lo + s + extend, s);
            s += extend;
        }

        const prefixStates = new Map<number, EntityState>();
        for (let i = lo; i < lo + s; i += 1) prefixStates.set(i, "sorted");
        for (let i = lo + s; i < hi; i += 1) prefixStates.set(i, "idle");
        yield emit(prefixStates, `Bound holds: |U| = ${length - s} ≤ ${PROPORTION}²·${s}.`, 1, {
            lo,
            hi,
            sorted: s,
        });

        if (s >= length) return;

        const pivot = arr[lo + Math.floor((s - 1) / 2)] as number;
        const mid = lo + Math.floor(s / 2);
        const leftLen = mid - lo;
        const rightLen = lo + s - mid;
        if (hi - lo - s < rightLen) {
            comparisons += insertionSort(arr, lo, hi);
            yield emit(
                new Map<number, EntityState>([[lo, "sorted"]]),
                `The remainder is smaller than R; insertion sort finishes [${lo}, ${hi}).`,
                2,
                { lo, hi },
            );
            return;
        }
        const rightStart = hi - rightLen;
        const splitStates = new Map<number, EntityState>();
        for (let i = lo; i < mid; i += 1) splitStates.set(i, "sorted");
        for (let i = mid; i < lo + s; i += 1) splitStates.set(i, "highlight");
        splitStates.set(lo + Math.floor((s - 1) / 2), "pivot");
        yield emit(
            splitStates,
            `Split S at its median ${pivot}: L keeps the left half, R moves to the far end.`,
            3,
            { lo, hi, median: pivot },
        );

        for (let t = 0; t < rightLen; t += 1) {
            const x = mid + t;
            const y = rightStart + t;
            const tmp = arr[x] as number;
            arr[x] = arr[y] as number;
            arr[y] = tmp;
            swaps += 1;
        }
        const moved = new Map<number, EntityState>();
        for (let i = mid; i < lo + s; i += 1) moved.set(i, "highlight");
        for (let i = rightStart; i < hi; i += 1) moved.set(i, "highlight");
        yield emit(moved, `Moved R of length ${rightLen} to [${rightStart}, ${hi}).`, 4, {
            lo,
            hi,
        });

        let i = mid;
        let j = rightStart - 1;
        while (i <= j) {
            while (i <= j) {
                comparisons += 1;
                if ((arr[i] as number) >= pivot) break;
                i += 1;
            }
            while (i <= j) {
                comparisons += 1;
                if ((arr[j] as number) <= pivot) break;
                j -= 1;
            }
            if (i <= j) {
                const tmp = arr[i] as number;
                arr[i] = arr[j] as number;
                arr[j] = tmp;
                swaps += 1;
                yield emit(
                    new Map<number, EntityState>([
                        [i, "swapped"],
                        [j, "swapped"],
                    ]),
                    `Partition around ${pivot}: exchange ${arr[j]} and ${arr[i]}.`,
                    5,
                    { lo, hi, left: i, right: j },
                );
                i += 1;
                j -= 1;
            }
        }
        yield emit(
            new Map<number, EntityState>([[i, "pivot"]]),
            `Partition boundary at ${i}: UL is at most ${pivot}, UR is at least ${pivot}.`,
            5,
            { lo, hi, boundary: i },
        );

        rotateLeft(arr, i, rightStart, hi);
        swaps += hi - i;
        yield emit(
            new Map<number, EntityState>([[i, "highlight"]]),
            `Rotate R in front of UR, forming two independent PESort subproblems.`,
            6,
            { lo, hi, split: i },
        );
        yield* pes(lo, i, leftLen);
        yield* pes(i, hi, rightLen);
    }

    if (arr.length > 0) {
        const initial = Math.min(INITIAL, arr.length);
        comparisons += insertionSort(arr, 0, initial);
        yield* pes(0, arr.length, initial);
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < arr.length; i += 1) finalStates.set(i, "sorted");
    yield emit(
        finalStates,
        `Done in ${comparisons} comparisons and ${swaps} swaps: ${arr.join(", ")}.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "proportion-extend-sort",
    name: "Proportion Extend Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(log n)" },
    defaultInput: [17, 4, 12, 8, 2, 19, 6, 14, 1, 11, 9, 3, 16, 7, 13, 5, 18, 10, 15, 20],
    visualType: "array",
    run,
    pseudocode: [
        "start with a sorted prefix S adjacent to an unsorted remainder U",
        "while |U| > p²·|S|: recursively sort S plus p·|S| elements of U",
        "if the range is small: insertion sort it and stop",
        "split S at its median into L and R",
        "move R to the far end, leaving L U R",
        "partition U around the median into UL and UR",
        "recurse on L+UL and on R+UR",
        "done: every range has been reduced to sorted order",
    ],
    education: {
        intuition:
            "Quicksort is fast until a pivot is badly chosen. PESort makes a bad pivot hard by keeping the unsorted part proportional to a sorted sample: before partitioning, it grows the sample until the remainder is bounded. The median of the sample is then a reliable pivot, and the two sides are again problems of the same shape.",
        invariants: [
            "S is sorted and every element of S is adjacent to U at the boundary being processed.",
            "|U| is bounded by p²·|S| before the partition step.",
            "After partitioning, every value in UL is at most the median and every value in UR is at least it.",
        ],
        correctness:
            "Growing S by recursively sorting S plus a slice of U preserves the invariant that S is sorted. Splitting S at its median and partitioning U places every element on the correct side of the median. The two recursive subproblems partition the original range, so induction on length yields a fully sorted array.",
        complexityRationale:
            "The ratio bound makes each partition remove a constant fraction of the range, so the recursion depth is logarithmic and total work is O(n log n). Only the recursion stack is used, O(log n) space.",
        uses: [
            "A quicksort-family sort with a worst-case proportion guarantee",
            "Teaching how sample size controls partition balance",
            "In-place comparison sorting without a merge buffer",
        ],
        references: [
            "Chen, Proportion Extend Sort, SIAM Journal on Computing, 2001",
            "Cole and Kandathil, The Average Case Analysis of Partition Sorts, 2004",
            "Chen, Symmetry Partition Sort, Software: Practice and Experience, 2007",
        ],
        workedExample:
            "Take a sorted prefix S of 4 elements and a much larger U. PESort first sorts S plus 8 more elements, making S 12 long, and repeats until U is at most 4·12. The median of S then partitions U; the left and right pieces become two smaller PESort problems.",
    },
};

export default module;
