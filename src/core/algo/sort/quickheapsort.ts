/**
 * quickheapsort.ts - Quickheapsort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Quickheapsort is the hybrid of quicksort and heapsort that keeps the
 * recursion shallow on purpose. It partitions a range around a pivot, which
 * leaves the pivot in its final position, then handles the two sides
 * differently: the smaller side is sorted recursively, while the larger side is
 * finished immediately with heapsort. Because recursion always shrinks to at
 * most half of the range, the call depth is O(log n) even on adversarial input,
 * and the heapsort side gives a worst-case O(n log n) bound.
 *
 * This is different from introsort, which keeps quicksorting both sides and
 * only falls back to heapsort when a depth counter runs out.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) worst case
 *   Space: O(log n) recursion depth (the array is sorted in place)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pivot is PURPLE (pivot).
 *   - Values under comparison are YELLOW (comparing).
 *   - The heap root and the slot it swaps with flash RED (swapped).
 *   - Settled positions turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - In place: only constant auxiliary storage besides the recursion stack.
 *   - Not stable: the partition and the heap both reorder equal values.
 *   - Depth is O(log n) because only the smaller partition recurses.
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
    const arr: number[] = Array.isArray(input)
        ? (input as unknown[]).filter(
              (v): v is number => typeof v === "number" && Number.isFinite(v),
          )
        : [5, 1, 8, 3, 9, 2, 7, 4];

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
            meta: { comparisons, swaps, ...extra },
        };
        step += 1;
        return frame;
    };

    const swap = (a: number, b: number): void => {
        const tmp = arr[a] as number;
        arr[a] = arr[b] as number;
        arr[b] = tmp;
    };

    yield emit(
        new Map(),
        "Initial array - quickheapsort partitions, then heap-sorts the larger side.",
        0,
    );

    function* siftDown(
        start: number,
        lo: number,
        hi: number,
    ): Generator<VisualFrame, void, unknown> {
        let root = start;
        while (true) {
            const left = lo + 2 * (root - lo) + 1;
            const right = left + 1;
            if (left > hi) {
                break;
            }
            let child = left;
            if (right <= hi) {
                comparisons += 1;
                yield emit(
                    new Map<number, EntityState>([
                        [root, "comparing"],
                        [left, "comparing"],
                        [right, "comparing"],
                    ]),
                    `Compare children ${arr[left]} and ${arr[right]}.`,
                    7,
                    { rangeLo: lo, rangeHi: hi },
                );
                if ((arr[right] as number) > (arr[left] as number)) {
                    child = right;
                }
            }
            comparisons += 1;
            yield emit(
                new Map<number, EntityState>([
                    [root, "comparing"],
                    [child, "comparing"],
                ]),
                `Compare root ${arr[root]} with child ${arr[child]}.`,
                7,
                { rangeLo: lo, rangeHi: hi },
            );
            if ((arr[root] as number) < (arr[child] as number)) {
                swap(root, child);
                swaps += 1;
                yield emit(
                    new Map<number, EntityState>([
                        [root, "swapped"],
                        [child, "swapped"],
                    ]),
                    `Sift ${arr[child]} below ${arr[root]}.`,
                    7,
                    { rangeLo: lo, rangeHi: hi },
                );
                root = child;
            } else {
                break;
            }
        }
    }

    function* heapSortRange(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (lo >= hi) {
            return;
        }
        yield emit(
            new Map<number, EntityState>([
                [lo, "highlight"],
                [hi, "highlight"],
            ]),
            `Heap-sort the range [${lo}..${hi}].`,
            5,
            { rangeLo: lo, rangeHi: hi },
        );
        for (let node = lo + Math.floor((hi - lo - 1) / 2); node >= lo; node -= 1) {
            yield emit(new Map([[node, "active"]]), `Sift down internal node ${node}.`, 5, {
                rangeLo: lo,
                rangeHi: hi,
            });
            yield* siftDown(node, lo, hi);
        }
        for (let end = hi; end > lo; end -= 1) {
            swap(lo, end);
            swaps += 1;
            yield emit(
                new Map<number, EntityState>([
                    [end, "sorted"],
                    [lo, "active"],
                ]),
                `Largest ${arr[end]} is final at ${end}.`,
                6,
                { rangeLo: lo, rangeHi: hi },
            );
            yield* siftDown(lo, lo, end - 1);
        }
        yield emit(new Map([[lo, "sorted"]]), `Range [${lo}..${hi}] is heap-sorted.`, 6, {
            rangeLo: lo,
            rangeHi: hi,
        });
    }

    function* sortRange(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (lo >= hi) {
            yield emit(
                new Map(lo === hi ? [[lo, "sorted"]] : []),
                `Range [${lo}..${hi}] has at most one element.`,
                1,
                {
                    rangeLo: lo,
                    rangeHi: hi,
                },
            );
            return;
        }

        const pivot = arr[hi] as number;
        let i = lo - 1;
        yield emit(new Map([[hi, "pivot"]]), `Partition [${lo}..${hi}] around pivot ${pivot}.`, 2, {
            rangeLo: lo,
            rangeHi: hi,
        });

        for (let j = lo; j < hi; j += 1) {
            comparisons += 1;
            yield emit(
                new Map<number, EntityState>([
                    [j, "comparing"],
                    [hi, "pivot"],
                ]),
                `Compare ${arr[j]} with pivot ${pivot}.`,
                2,
                { rangeLo: lo, rangeHi: hi },
            );
            if ((arr[j] as number) <= pivot) {
                i += 1;
                if (i !== j) {
                    swap(i, j);
                    swaps += 1;
                    yield emit(
                        new Map<number, EntityState>([
                            [i, "swapped"],
                            [j, "swapped"],
                        ]),
                        `Move ${arr[i]} into the low partition.`,
                        2,
                        { rangeLo: lo, rangeHi: hi },
                    );
                }
            }
        }

        swap(i + 1, hi);
        swaps += 1;
        const m = i + 1;
        yield emit(new Map([[m, "sorted"]]), `Pivot ${pivot} is final at index ${m}.`, 2, {
            rangeLo: lo,
            rangeHi: hi,
        });

        const leftSize = m - lo;
        const rightSize = hi - m;
        if (leftSize < rightSize) {
            yield emit(
                new Map<number, EntityState>([
                    [lo, "active"],
                    [hi, "active"],
                ]),
                "Left side is smaller: recurse there and heap-sort the right side.",
                3,
                { rangeLo: lo, rangeHi: hi },
            );
            yield* sortRange(lo, m - 1);
            yield* heapSortRange(m + 1, hi);
        } else {
            yield emit(
                new Map<number, EntityState>([
                    [lo, "active"],
                    [hi, "active"],
                ]),
                "Right side is smaller: heap-sort the left side and recurse there.",
                4,
                { rangeLo: lo, rangeHi: hi },
            );
            yield* heapSortRange(lo, m - 1);
            yield* sortRange(m + 1, hi);
        }
    }

    yield* sortRange(0, arr.length - 1);

    yield emit(
        new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Done: sorted with ${comparisons} comparisons and ${swaps} swaps.`,
        8,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Quicksort is fast on average but can recurse deeply on bad pivots. Quickheapsort removes that risk by never recursing on both sides: after a partition it recurses on the smaller side and finishes the larger side with heapsort. The recursion depth is therefore logarithmic, and the heapsort half guarantees O(n log n) even when the partitions are lopsided.",
        invariants: [
            "After a partition, every value left of the pivot is at most the pivot and every value right of it is greater.",
            "The pivot's index is final and is not touched again.",
            "Recursion only ever enters a range at most half as large as its parent.",
        ],
        correctness:
            "Partitioning places the pivot in its final position and separates the two sides. Sorting each side independently therefore sorts the whole range. The algorithm does exactly that: one side by recursion, the other by heapsort, both correct on their own. The recursion terminates because the recursive side is strictly smaller, and the heapsort side terminates because extraction shrinks the heap each round.",
        complexityRationale:
            "Each level of recursion partitions a range and heap-sorts a sibling range; the total work at a level is O(size log size) in the worst case and the recursion depth is O(log n) because only the smaller side recurses. The overall bound is O(n log n). The stack holds O(log n) frames and the array is sorted in place.",
        uses: [
            "Teaching hybrid sorts and worst-case guarantees",
            "Comparing introsort's depth cutoff with quickheapsort's smaller-side rule",
            "Situations where recursion depth must stay bounded",
        ],
        references: [
            "Cantone and Cincotti, QuickHeapsort: An Efficient Mix of Classical Sorting Algorithms, Theoretical Computer Science, 2002",
            "Musser, Introspective Sorting and Selection Algorithms, Software: Practice and Experience, 1997",
        ],
        workedExample:
            "Start [5, 1, 8, 3, 9, 2, 7, 4] with pivot 4. The partition puts [1, 3, 2] left of 4 and [5, 8, 9, 7] right. The right side is larger, so the left side is sorted recursively and the right side is finished with heapsort, which builds a max-heap and repeatedly moves its root to the end. The result is [1, 2, 3, 4, 5, 7, 8, 9].",
    },
    id: "quickheapsort",
    name: "Quickheapsort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(log n)" },
    defaultInput: [5, 1, 8, 3, 9, 2, 7, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start: A[0..n-1], lo ← 0, hi ← n-1",
        "if lo ≥ hi: the range has at most one element, return",
        "partition A[lo..hi] around pivot p; p lands at final index m",
        "if left side is smaller: sort it recursively, then heap-sort the right side",
        "else: heap-sort the left side, then sort the right side recursively",
        "heap-sort a range: build a max-heap by sifting down every internal node",
        "swap the heap root with the last heap slot; the largest is now final",
        "shrink the heap and sift the new root down",
        "done: the whole array is sorted",
    ],
};

export default module;
