/**
 * merge-path-sort.ts – Merge Path Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Merge Path Sort is bottom-up merge sort whose merges are split into
 * independent chunks the way a parallel merge would be. For two sorted runs A
 * and B, the merge path is the staircase from (0, 0) to (|A|, |B|) that moves
 * right when the next B element is smaller and down when the next A element is
 * smaller. A binary search finds where any diagonal i + j = k crosses that
 * staircase, which partitions the merge into chunks that can be processed in
 * parallel. This module computes those split points, merges each chunk in
 * order, and doubles the run width until one run covers the array.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – O(log n) merge rounds, O(n) work per round
 *   Space: O(n) for the merge buffers and split points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Elements being compared are YELLOW (comparing).
 *   - A value written into its merged position is RED (swapped).
 *   - Completed runs are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: the merge takes the left run on ties.
 *   - The merge path splits are exactly the work boundaries a parallel merge
 *     would hand to separate threads.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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
 * Find the intersection of the merge path with the diagonal i + j = diagonal.
 *
 * @param a Left sorted run.
 * @param b Right sorted run.
 * @param diagonal Number of elements that must lie before the split.
 * @returns The index i into `a` at the split; j is `diagonal - i`.
 */
function mergePathSplit(a: number[], b: number[], diagonal: number): number {
    let low = Math.max(0, diagonal - b.length);
    let high = Math.min(diagonal, a.length);

    while (low < high) {
        const i = (low + high) >> 1;
        const j = diagonal - i;
        if (i < a.length && j > 0 && (a[i] as number) < (b[j - 1] as number)) {
            low = i + 1;
        } else if (i > 0 && j < b.length && (b[j] as number) < (a[i - 1] as number)) {
            high = i;
        } else {
            return i;
        }
    }
    return low;
}

/**
 * The Merge Path Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const arr = Array.isArray(input) ? [...(input as number[])] : [7, 2, 9, 4, 1, 8, 5, 3];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let writes = 0;
    let chunks = 0;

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
            meta: { comparisons, writes, chunks },
        };
        step += 1;
    }

    // Frame 0: the untouched input.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array – merge path will split each merge into chunks.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, writes, chunks },
    };
    step += 1;

    /** Merge [lo, mid) and [mid, hi) using merge-path chunk boundaries. */
    function* merge(lo: number, mid: number, hi: number): Generator<VisualFrame, void, unknown> {
        const left = arr.slice(lo, mid);
        const right = arr.slice(mid, hi);
        const total = left.length + right.length;
        const parts = Math.max(1, Math.min(4, total >> 2));

        let leftIndex = 0;
        let rightIndex = 0;

        for (let part = 1; part <= parts; part += 1) {
            const diagonal = part === parts ? total : Math.floor((part * total) / parts);
            const splitLeft = mergePathSplit(left, right, diagonal);
            const splitRight = diagonal - splitLeft;
            chunks += 1;

            const splitStates = new Map<number, EntityState>();
            if (lo + diagonal - 1 < hi) {
                splitStates.set(lo + diagonal - 1, "highlight");
            }
            yield* emit(
                splitStates,
                `Merge path split ${part}: (${splitLeft}, ${splitRight}) on diagonal ${diagonal}.`,
                1,
            );

            while (leftIndex < splitLeft || rightIndex < splitRight) {
                comparisons += 1;
                let next: number;
                if (
                    leftIndex < splitLeft &&
                    (rightIndex >= splitRight ||
                        (left[leftIndex] as number) <= (right[rightIndex] as number))
                ) {
                    next = left[leftIndex] as number;
                    leftIndex += 1;
                } else {
                    next = right[rightIndex] as number;
                    rightIndex += 1;
                }

                arr[lo + leftIndex + rightIndex - 1] = next;
                writes += 1;
                const states = new Map<number, EntityState>([
                    [lo + leftIndex + rightIndex - 1, "swapped"],
                ]);
                yield* emit(
                    states,
                    `Write ${next} at position ${lo + leftIndex + rightIndex - 1}.`,
                    2,
                );
            }
        }
    }

    // Bottom-up merge rounds: widths 1, 2, 4, ...
    for (let width = 1; width < n; width *= 2) {
        for (let lo = 0; lo < n; lo += 2 * width) {
            const mid = Math.min(lo + width, n);
            const hi = Math.min(lo + 2 * width, n);
            if (mid < hi) {
                yield* merge(lo, mid, hi);
            }
        }

        const roundStates = new Map<number, EntityState>();
        for (let k = 0; k < n; k += 2 * width) {
            const end = Math.min(k + 2 * width, n);
            for (let p = k; p < end; p += 1) {
                roundStates.set(p, "sorted");
            }
        }
        yield* emit(roundStates, `Width ${width * 2} runs are now sorted.`, 3);
    }

    // Final frame: the whole array is sorted.
    const sortedStates = new Map<number, EntityState>();
    arr.forEach((_, index) => sortedStates.set(index, "sorted"));
    yield {
        stepNumber: step,
        entities: makeBars(arr, sortedStates),
        edges: [],
        description: `Array sorted with ${comparisons} comparisons, ${writes} writes and ${chunks} merge-path chunks.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, writes, chunks, values: [...arr] },
    };
}

/** The Merge Path Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "merge-path-sort",
    name: "Merge Path Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [7, 2, 9, 4, 1, 8, 5, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start: bottom-up merge with run width 1, 2, 4, ...",
        "for each pair of runs: binary search the k-th diagonal i+j=k for the merge-path crossing, moving right while A[i] < B[j-1] and left while B[j] < A[i-1]",
        "merge each chunk sequentially between consecutive split points",
        "double the run width and repeat",
        "done: one sorted run covers the array",
    ],
    education: {
        intuition:
            "Merging two sorted runs is a walk along a staircase through a grid: down means take from A, right means take from B. If you want to split that merge among workers, you need to know where the staircase crosses a given diagonal, and a binary search answers that without walking the whole path.",
        invariants: [
            "Before a merge, both runs are sorted.",
            "After each chunk, the written prefix is the first k merged elements.",
            "The split points are monotone: later diagonals never move backwards.",
        ],
        correctness:
            "The merge-path binary search returns a point where every element before the split is at most every element after it, matching the sequential merge's decision boundary. Merging each chunk between consecutive boundaries reproduces exactly the sequential merge, so each round produces sorted runs of twice the width.",
        complexityRationale:
            "Each merge round touches n elements and there are log n rounds, so the time is O(n log n). Computing one split is O(log n), negligible per chunk. Buffers for the runs and split points take O(n) space.",
        uses: [
            "Parallel and GPU merging",
            "Cache-friendly chunked merges",
            "Teaching how merge boundaries can be found by binary search",
        ],
        references: [
            "Odeh and Green, Merging in Parallel (1981)",
            "Sitchinava, Parallel External Sorting, in Encyclopedia of Algorithms",
        ],
        workedExample:
            "A = [1, 4, 7], B = [2, 3, 9], diagonal 4. Binary search finds i = 2, j = 2: the first four merged values are 1, 2, 3, 4. The next chunk starts at A[2] = 7 and B[2] = 9.",
    },
};

export default module;
