/**
 * wave-sort.ts - Wave Sort (W-Sort)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Wave sort grows a sorted region from the right end of the array and uses the
 * median of that region as the pivot for partitioning the unsorted data to its
 * left. The two cooperating routines are the up-wave, which expands the sorted
 * region, and the down-wave, which partitions and then recurses on the two new
 * unsorted/sorted pairs. Because pivots come from an ever-growing sorted
 * region, pivot quality improves with the input size instead of relying on a
 * fixed-size sample. The recursion depth stays logarithmic.
 *
 * The block swap moves the two partition pieces without a full rotation, so
 * each displaced element is written once per block-swap step.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log^2 n) worst, about O(n log n) on average
 *   Space: O(log n) recursion stack, in place
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The chosen pivot is YELLOW (pivot).
 *   - The partition split and the swapped blocks are PINK (highlight).
 *   - The growing sorted region is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - In place, not stable.
 *   - Dynamic pivot selection instead of a fixed median-of-three sample.
 *   - Block swapping reduces element moves compared with a rotation.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param values The values to draw, in display order.
 * @param states Optional index -> state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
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
 * The Wave Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [7, 2, 9, 4, 1, 8, 3, 6, 5];

    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    let blockSwaps = 0;

    function frame(
        line: number,
        description: string,
        marks: Array<[number, EntityState]> = [],
    ): VisualFrame {
        const states = new Map<number, EntityState>();
        for (const [index, state] of marks) {
            if (index >= 0 && index < arr.length) states.set(index, state);
        }
        const result: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: { comparisons, swaps, blockSwaps },
        };
        step += 1;
        return result;
    }

    function partition(left: number, right: number, pivotIndex: number): number {
        let i = left - 1;
        let j = right;
        const pivot = arr[pivotIndex] as number;
        for (;;) {
            for (;;) {
                i += 1;
                if (i === j) return i;
                comparisons += 1;
                if ((arr[i] as number) > pivot) break;
            }
            for (;;) {
                j -= 1;
                if (j === i) return i;
                comparisons += 1;
                if ((arr[j] as number) < pivot) break;
            }
            const tmp = arr[i] as number;
            arr[i] = arr[j] as number;
            arr[j] = tmp;
            swaps += 1;
        }
    }

    function blockSwapShortLeft(m: number, p: number, ll: number): void {
        let tmp = arr[m] as number;
        let init = m;
        let j = m;
        const nm = p - ll + 1;
        let k = 0;
        for (let count = 0; count < p - m + 1; count += 1) {
            if (j >= nm) {
                k = j - nm + m;
                if (k === init) {
                    init += 1;
                    arr[j] = tmp;
                    j = init;
                    tmp = arr[j] as number;
                    continue;
                }
            } else {
                k = j + ll;
            }
            arr[j] = arr[k] as number;
            j = k;
            blockSwaps += 1;
        }
    }

    function blockSwapShortRight(m: number, r: number, p: number): void {
        let i = m;
        const tmp = arr[i] as number;
        let j = r;
        while (j < p) {
            arr[i] = arr[j] as number;
            i += 1;
            arr[j] = arr[i] as number;
            j += 1;
            blockSwaps += 1;
        }
        arr[i] = arr[j] as number;
        arr[j] = tmp;
        blockSwaps += 1;
    }

    function blockSwap(m: number, r: number, p: number): number {
        const ll = r - m;
        if (ll === 0) return 0;
        const lr = p - r + 1;
        if (lr <= ll) {
            blockSwapShortRight(m, r, p);
        } else {
            blockSwapShortLeft(m, p, ll);
        }
        return ll;
    }

    function* upwave(start: number, end: number): Generator<VisualFrame, void, unknown> {
        if (start === end) return;

        yield frame(1, `Up-wave expands the working set [${start}..${end}].`, [[end, "sorted"]]);

        let sortedStart = end;
        let sortedLength = 1;
        let leftBound = end - 1;
        const length = end - start + 1;

        for (;;) {
            yield* downwave(leftBound, sortedStart, end);
            sortedStart = leftBound;
            sortedLength = end - sortedStart + 1;
            if (length < sortedLength << 2) break;
            leftBound = end - (sortedLength << 1) + 1;
        }

        yield* downwave(start, sortedStart, end);
    }

    function* downwave(
        start: number,
        sortedStart: number,
        end: number,
    ): Generator<VisualFrame, void, unknown> {
        if (sortedStart - start === 0) return;

        const p = sortedStart + Math.floor((end - sortedStart) / 2);
        yield frame(2, `Down-wave chooses pivot ${arr[p]} at index ${p}.`, [[p, "pivot"]]);

        const m = partition(start, sortedStart, p);
        yield frame(3, `Partition split at index ${m} around pivot ${arr[p]}.`, [
            [p, "pivot"],
            [m, "highlight"],
        ]);

        if (m === sortedStart) {
            yield frame(4, "No block swap: the split already sits at the sorted boundary.");
            yield frame(5, `Continue with the region left of pivot index ${p}.`, [[p, "pivot"]]);
            if (p === sortedStart) {
                yield* upwave(start, sortedStart - 1);
                return;
            }
            yield* downwave(start, sortedStart, p - 1);
            return;
        }

        const ll = blockSwap(m, sortedStart, p);
        yield frame(4, `Block-swapped ${ll} element(s) around the pivot at ${p}.`, [
            [m, "highlight"],
            [sortedStart, "highlight"],
            [p, "pivot"],
        ]);

        yield frame(5, "Continue on the two unsorted/sorted pairs.", [
            [m, "highlight"],
            [p, "pivot"],
        ]);

        if (m === start) {
            if (p === sortedStart) {
                yield* upwave(m + 1, end);
                return;
            }
            const nextP = p + 1;
            yield* downwave(m + nextP - sortedStart, nextP, end);
            return;
        }

        if (p === sortedStart) {
            yield* upwave(start, m - 1);
            yield* upwave(m + 1, end);
            return;
        }

        yield* downwave(start, m, m + p - sortedStart - 1);
        yield* downwave(m + p - sortedStart + 1, p + 1, end);
    }

    yield frame(0, "Initial array - the sorted region starts as the last element.");

    if (arr.length >= 2) {
        yield* upwave(0, arr.length - 1);
    }

    const sortedStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield {
        stepNumber: step,
        entities: makeBars(arr, sortedStates),
        edges: [],
        description: `Done - sorted with ${comparisons} comparison(s), ${swaps} swap(s), ${blockSwaps} block move(s).`,
        codeLineNumber: 6,
        layout: "array",
        meta: { comparisons, swaps, blockSwaps },
    };
}

/** The Wave Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "wave-sort",
    name: "Wave Sort (W-Sort)",
    category: "sorting",
    complexity: { time: "O(n log^2 n) worst", space: "O(log n)" },
    defaultInput: [7, 2, 9, 4, 1, 8, 3, 6, 5],
    visualType: "array",
    run,
    pseudocode: [
        "start: A[0..n-1], the sorted region initially holds A[n-1]",
        "up-wave: expand the working set leftward and call down-wave",
        "down-wave: choose pivot p as the median of the sorted region",
        "partition the unsorted region around p, returning split m",
        "block-swap the right unsorted part with the left sorted part",
        "recurse on both sides, or restart up-wave when one side is exhausted",
        "done: A is sorted",
    ],
    education: {
        intuition:
            "Grow a sorted region from the right and use its median as the pivot. Because the region keeps growing, the pivot is chosen from more and more data, which makes bad splits increasingly unlikely without a separate sampling pass. Block swaps move the pieces into place with fewer writes than a rotation.",
        invariants: [
            "The region [sortedStart..end] is sorted before every down-wave.",
            "Elements left of the pivot are not greater than it and elements right of it are not smaller.",
        ],
        correctness:
            "Partitioning places every element on the correct side of the pivot, and the pivot is the median of the sorted region, so both sides receive a balanced share of the remaining values. Block swapping preserves the elements while exchanging the two pieces. Recursing on the two halves sorts them, and the up-wave only stops expanding once the whole range has entered the working set.",
        complexityRationale:
            "Each down-wave partitions a range once, and the expanding sorted region keeps the pivot near the median, giving about O(n log n) comparisons on average. The worst case is O(n log^2 n). Only the recursion stack is used, O(log n) deep.",
        uses: [
            "An alternative partitioning strategy for in-place comparison sort",
            "Teaching dynamic pivot selection and block swaps",
            "A case study in trading element moves for comparisons",
        ],
        references: [
            "Wei, Wave Sort (W-Sort): A Novel In-Place Algorithm with Dynamic Pivoting, arXiv:2505.13552, 2025",
            "Sedgewick and Wayne, Algorithms, 4th edition (partitioning)",
        ],
        workedExample:
            "For [7, 2, 9, 4, 1, 8, 3, 6, 5] the sorted region starts at 5. The down-wave pivots on 5, partitions the left part, block-swaps the split pieces, and recurses until every element is in order.",
    },
};

export default module;
