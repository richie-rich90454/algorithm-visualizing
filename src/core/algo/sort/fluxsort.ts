/**
 * fluxsort.ts – Fluxsort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fluxsort is an adaptive, stable partition sort. Before splitting a segment
 * it looks for order that is already present: a nondecreasing segment is left
 * alone, and a strictly decreasing segment is reversed. Otherwise it picks a
 * median-of-three pivot and performs a stable three-way partition into
 * elements less than, equal to, and greater than the pivot. Stability comes
 * from preserving the original order inside each bucket. The less and greater
 * buckets are then sorted recursively while the equal bucket is already in its
 * final place. Small segments finish with insertion sort.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) average, O(n²) worst case (unlucky pivots)
 *   Space: O(n) auxiliary for one partition plus O(log n) recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pivot and its equal bucket are PURPLE (pivot).
 *   - Elements below the pivot are PINK (highlight); above are YELLOW.
 *   - A slot just written back flashes RED (swapped).
 *   - Finished segments turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: bucket order is preserved, and buckets are concatenated in key
 *     order.
 *   - Adaptive: ordered and reversed segments cost only a linear scan.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine to fill.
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

/** Return the median of three numbers. */
function median3(a: number, b: number, c: number): number {
    if (a > b) {
        [a, b] = [b, a];
    }
    if (b > c) {
        [b, c] = [c, b];
    }
    return a > b ? a : b;
}

/**
 * The Fluxsort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [7, 2, 9, 4, 4, 1, 8, 3, 6, 5];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let moves = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves },
    });

    /**
     * Sort the segment [lo, hi).
     *
     * @param isRoot Whether this is the outer call (used to show the two
     *               adaptation checks even when neither succeeds).
     */
    function* flux(lo: number, hi: number, isRoot: boolean): Generator<VisualFrame, void, unknown> {
        const length = hi - lo;
        if (length <= 1) {
            return;
        }

        // --------------------------------------------------------------
        // Small segment: insertion sort.
        // --------------------------------------------------------------
        if (length <= 8) {
            for (let i = lo + 1; i < hi; i += 1) {
                const key = arr[i];
                if (key === undefined) {
                    continue;
                }
                let j = i - 1;
                while (j >= lo) {
                    const cur = arr[j];
                    if (cur === undefined || cur <= key) {
                        break;
                    }
                    arr[j + 1] = cur;
                    moves += 1;
                    yield frame(
                        new Map<number, EntityState>([
                            [j, "comparing"],
                            [j + 1, "swapped"],
                        ]),
                        `Insert ${key}: shift ${cur} right.`,
                        1,
                    );
                    j -= 1;
                }
                arr[j + 1] = key;
            }
            yield frame(
                new Map<number, EntityState>([
                    [lo, "sorted"],
                    [Math.max(lo, hi - 1), "sorted"],
                ]),
                `Segment [${lo}, ${hi}) finished by insertion sort.`,
                1,
            );
            return;
        }

        // --------------------------------------------------------------
        // Adaptation: detect an ascending or strictly descending segment.
        // --------------------------------------------------------------
        let ascending = true;
        let descending = true;
        for (let i = lo + 1; i < hi; i += 1) {
            const cur = arr[i];
            const prev = arr[i - 1];
            if (cur === undefined || prev === undefined) {
                continue;
            }
            if (cur < prev) {
                ascending = false;
            }
            if (cur >= prev) {
                descending = false;
            }
            if (!ascending && !descending) {
                break;
            }
        }

        if (isRoot) {
            yield frame(new Map(), "Checking whether the whole segment is already ascending.", 2);
            yield frame(new Map(), "Checking whether the whole segment is strictly descending.", 3);
        }

        if (ascending) {
            if (!isRoot) {
                yield frame(new Map(), `Segment [${lo}, ${hi}) is already ascending.`, 2);
            }
            return;
        }

        if (descending) {
            for (let a = lo, b = hi - 1; a < b; a += 1, b -= 1) {
                const left = arr[a] as number;
                const right = arr[b] as number;
                arr[a] = right;
                arr[b] = left;
                moves += 1;
                yield frame(
                    new Map<number, EntityState>([
                        [a, "swapped"],
                        [b, "swapped"],
                    ]),
                    `Reverse the descending segment: swap ${left} and ${right}.`,
                    3,
                );
            }
            return;
        }

        // --------------------------------------------------------------
        // Pivot: median of the first, middle, and last values.
        // --------------------------------------------------------------
        const first = arr[lo] as number;
        const middle = arr[lo + ((length - 1) >> 1)] as number;
        const last = arr[hi - 1] as number;
        const pivot = median3(first, middle, last);

        const pivotStates = new Map<number, EntityState>();
        for (let i = lo; i < hi; i += 1) {
            if (arr[i] === pivot) {
                pivotStates.set(i, "pivot");
            }
        }
        yield frame(pivotStates, `Pivot is ${pivot} (median of ${first}, ${middle}, ${last}).`, 4);

        // --------------------------------------------------------------
        // Stable three-way partition. The buckets are written back in the
        // order less, equal, greater, so equal keys keep their order.
        // --------------------------------------------------------------
        let lessEnd = lo;
        let greaterStart = hi;
        {
            const less: number[] = [];
            const equal: number[] = [];
            const greater: number[] = [];
            const classifyStates = new Map<number, EntityState>();

            for (let i = lo; i < hi; i += 1) {
                const value = arr[i];
                if (value === undefined) {
                    continue;
                }
                comparisons += 1;
                if (value < pivot) {
                    less.push(value);
                    classifyStates.set(i, "highlight");
                } else if (value > pivot) {
                    greater.push(value);
                    classifyStates.set(i, "comparing");
                } else {
                    equal.push(value);
                    classifyStates.set(i, "pivot");
                }
            }
            yield frame(
                classifyStates,
                `Classified ${less.length} below, ${equal.length} equal, ${greater.length} above ${pivot}.`,
                5,
            );

            let k = lo;
            for (const value of less) {
                arr[k] = value;
                moves += 1;
                yield frame(
                    new Map<number, EntityState>([[k, "swapped"]]),
                    `Write ${value} to ${k}.`,
                    5,
                );
                k += 1;
            }
            for (const value of equal) {
                arr[k] = value;
                moves += 1;
                yield frame(
                    new Map<number, EntityState>([[k, "pivot"]]),
                    `Write equal value ${value} to ${k}.`,
                    5,
                );
                k += 1;
            }
            for (const value of greater) {
                arr[k] = value;
                moves += 1;
                yield frame(
                    new Map<number, EntityState>([[k, "swapped"]]),
                    `Write ${value} to ${k}.`,
                    5,
                );
                k += 1;
            }

            lessEnd = lo + less.length;
            greaterStart = lessEnd + equal.length;
        }

        yield frame(
            new Map<number, EntityState>([
                [lo, "highlight"],
                [greaterStart, "highlight"],
            ]),
            `Partition done: recurse on [${lo}, ${lessEnd}) and [${greaterStart}, ${hi}).`,
            6,
        );

        yield* flux(lo, lessEnd, false);
        yield* flux(greaterStart, hi, false);
    }

    yield frame(
        new Map(),
        "Initial array – Fluxsort checks for existing order before partitioning.",
        0,
    );
    yield* flux(0, n, true);
    const doneStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield frame(doneStates, `Array sorted with ${comparisons} comparisons and ${moves} moves.`, 7);
}

/** The Fluxsort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Look first, sort second. Fluxsort skips ascending segments, flips descending ones, and otherwise splits around a median pivot into three stable buckets. The equal bucket is finished immediately, so only the outer buckets recurse.",
        invariants: [
            "Before a recursive call, every element in the less bucket is at most the pivot and every element in the greater bucket is at least the pivot.",
            "Elements inside each bucket keep their original relative order.",
            "The equal bucket occupies its final contiguous range.",
        ],
        correctness:
            "The three-way partition places all keys below the pivot first, then keys equal to it, then keys above it, and stability preserves ties. Recursively sorting the outer buckets therefore orders the whole segment. Reversing a strictly descending segment is a valid shortcut because it produces the same multiset in ascending order.",
        complexityRationale:
            "Each level partitions its segment in linear time. With balanced pivots the recursion depth is O(log n), giving O(n log n) comparisons and moves on average. A consistently bad pivot gives O(n²). The partition buffers total O(n) per level and recursion adds O(log n) stack space.",
        uses: [
            "Stable sorting where equal records must keep their input order",
            "Sorting data with many duplicate keys",
            "Adaptive sorting of data with long ordered stretches",
        ],
        references: [
            "Fluxsort: a stable adaptive partition sort, open-source implementation notes",
            "Sedgewick and Wayne, Algorithms, Chapter 2 (quicksort and stability)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.2",
        ],
        workedExample:
            "For [7, 2, 9, 4, 4, 1] with pivot 4, the stable buckets are [2, 1] below, [4, 4] equal, and [7, 9] above. Writing them back gives [2, 1, 4, 4, 7, 9]; the equal pair is finished, and the two outer buckets are sorted recursively.",
    },
    id: "fluxsort",
    name: "Fluxsort",
    category: "sorting",
    complexity: { time: "O(n log n) average", space: "O(n)" },
    defaultInput: [7, 2, 9, 4, 4, 1, 8, 3, 6, 5],
    visualType: "array",
    run,
    pseudocode: [
        "start: fluxsort the whole array",
        "if the segment is small: insertion-sort it and return",
        "if the segment is already nondecreasing: leave it unchanged",
        "if the segment is strictly decreasing: reverse it",
        "choose the pivot as the median of the first, middle, and last values",
        "stable-partition into less, equal, greater (original order preserved)",
        "recurse on the less and greater parts; the equal part is already placed",
        "done: the array is sorted",
    ],
};

export default module;
