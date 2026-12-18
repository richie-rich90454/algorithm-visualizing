/**
 * bentley-mcilroy-quicksort.ts - Bentley-McIlroy Quicksort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A three-way quicksort that handles duplicate keys during the partition
 * itself. While scanning inward from both ends, every element equal to the
 * pivot is swapped out to the far ends of the range. When the scan finishes,
 * those equal elements are swapped back into the middle, producing three
 * regions - smaller, equal, larger - in a single pass. The recursion then
 * skips the equal region entirely, so arrays with many repeated keys cost
 * close to linear time instead of degenerating to quadratic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) average, O(n^2) worst (adversarial pivots), O(n) when
 *          only a few distinct keys exist
 *   Space: O(log n) recursion stack on average - the partition is in place
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current pivot is PURPLE (pivot).
 *   - The two scanning pointers are YELLOW (comparing).
 *   - Elements equal to the pivot collected at the ends are PINK (highlight).
 *   - A pair that just exchanged places flashes RED (swapped).
 *   - The final frame paints every bar GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable.
 *   - Equal keys are grouped in one pass and never compared again.
 *   - Median-of-three pivot selection avoids the common sorted-input trap.
 *   - The equal-at-the-ends trick is the idea Bentley and McIlroy added to
 *     the classic Hoare partition in "Engineering a Sort Function" (1993).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index -> state overrides for this frame.
 * @returns An array of `VisualEntity` bars with zeroed positions.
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
 * The Bentley-McIlroy Quicksort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy - the generator must never mutate its caller's input.
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [5, 3, 8, 3, 1, 9, 3, 7, 2, 8, 4, 6];

    let step = 0;
    let comparisons = 0;
    let swaps = 0;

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
        meta: { comparisons, swaps, ...extra },
    });

    /** Swap two positions and count it. */
    const swap = (a: number, b: number): void => {
        const left = arr[a] as number;
        const right = arr[b] as number;
        arr[a] = right;
        arr[b] = left;
        swaps += 1;
    };

    /** Paint a set of indices in one state, plus the pivot. */
    const mark = (
        indices: number[],
        state: EntityState,
        pivotIndex: number,
    ): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const index of indices) {
            states.set(index, state);
        }
        states.set(pivotIndex, "pivot");
        return states;
    };

    // Frame 0: untouched input.
    yield frame(
        new Map(),
        "Initial array - duplicates will be pulled to the ends during each partition.",
        0,
    );
    step += 1;

    /**
     * Sort arr[lo..hi] in place, yielding one frame per visible event.
     * The equal-key zones make this a fat-pivot partition.
     */
    function* sortRange(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (hi <= lo) {
            return;
        }

        // Median-of-three: order the first, middle, and last entries.
        const mid = lo + Math.floor((hi - lo) / 2);
        if ((arr[mid] as number) < (arr[lo] as number)) {
            swap(lo, mid);
        }
        if ((arr[hi] as number) < (arr[lo] as number)) {
            swap(lo, hi);
        }
        if ((arr[hi] as number) < (arr[mid] as number)) {
            swap(mid, hi);
        }
        const pivot = arr[mid] as number;

        yield frame(
            mark([], "pivot", mid),
            `Range [${lo}..${hi}] - median-of-three pivot is ${pivot} at index ${mid}.`,
            1,
            { lo, hi, pivot },
        );
        step += 1;

        let i = lo;
        let j = hi;
        let p = lo;
        let q = hi;

        // Main fat-pivot scan.
        while (i <= j) {
            // Advance the left pointer over smaller keys, the right over larger.
            while (i <= j && (arr[i] as number) < pivot) {
                i += 1;
            }
            while (i <= j && (arr[j] as number) > pivot) {
                j -= 1;
            }
            comparisons += 1;

            if (i > j) {
                yield frame(
                    mark(
                        [i, j].filter((k) => k >= lo && k <= hi),
                        "comparing",
                        mid,
                    ),
                    `Scan complete inside [${lo}..${hi}] - pointers crossed at i=${i}, j=${j}.`,
                    3,
                    { lo, hi, i, j },
                );
                step += 1;
                break;
            }
            if (i === j) {
                // The lone remaining element is equal to the pivot.
                yield frame(
                    mark([i], "comparing", mid),
                    `Pointer met at ${i} on a key equal to pivot ${pivot} - scan complete.`,
                    3,
                    { lo, hi, i, j },
                );
                step += 1;
                i += 1;
                j -= 1;
                break;
            }

            yield frame(
                mark([i, j], "comparing", mid),
                `Comparing A[${i}]=${String(arr[i])} and A[${j}]=${String(arr[j])} against pivot ${pivot}.`,
                2,
                { lo, hi, i, j },
            );
            step += 1;

            swap(i, j);

            if ((arr[i] as number) === pivot) {
                swap(p, i);
                p += 1;
            }
            if ((arr[j] as number) === pivot) {
                swap(q, j);
                q -= 1;
            }

            yield frame(
                mark(
                    [i, j, p - 1, q + 1].filter((k) => k >= lo && k <= hi),
                    "swapped",
                    mid,
                ),
                `Swapped the out-of-order pair; equal keys now sit at the ends (p=${p}, q=${q}).`,
                4,
                { lo, hi, i, j, p, q },
            );
            step += 1;

            i += 1;
            j -= 1;
        }

        // Move the equal keys from both ends into the middle block.
        for (let k = lo; k < p; k += 1) {
            swap(k, j);
            j -= 1;
        }
        for (let k = hi; k > q; k -= 1) {
            swap(k, i);
            i += 1;
        }

        yield frame(
            new Map<number, EntityState>(
                Array.from(
                    { length: Math.max(0, i - j - 1) },
                    (_, offset) => [j + 1 + offset, "sorted"] as [number, EntityState],
                ),
            ),
            `Equal keys compacted into [${j + 1}..${i - 1}] - that block is final and skipped by recursion.`,
            5,
            { lo, hi, i, j },
        );
        step += 1;

        yield frame(
            new Map(),
            `Recursing on the strictly-smaller [${lo}..${j}] and strictly-larger [${i}..${hi}] regions.`,
            6,
            {
                lo,
                hi,
                i,
                j,
            },
        );
        step += 1;

        // Recurse only on the strictly-smaller and strictly-larger regions.
        yield* sortRange(lo, j);
        yield* sortRange(i, hi);
    }

    yield* sortRange(0, arr.length - 1);

    // Final frame: everything is in order.
    yield frame(
        new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
        `Array sorted in ${comparisons} comparisons and ${swaps} swaps.`,
        7,
        { sorted: true },
    );
}

/** The Bentley-McIlroy Quicksort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bentley-mcilroy-quicksort",
    name: "Bentley-McIlroy Quicksort",
    category: "sorting",
    complexity: { time: "O(n log n) average", space: "O(log n)" },
    // Duplicates everywhere, so the fat-pivot behavior is visible.
    defaultInput: [5, 3, 8, 3, 1, 9, 3, 7, 2, 8, 4, 6],
    visualType: "array",
    run,
    pseudocode: [
        "choose pivot ← median of A[lo], A[mid], A[hi]",
        "i ← lo, j ← hi; p ← lo, q ← hi (equal zones at the ends)",
        "advance i while A[i] < pivot; retreat j while A[j] > pivot",
        "if i > j: stop the scan",
        "swap A[i] and A[j]; park equal keys at the ends; i ← i+1, j ← j-1; repeat",
        "compact both equal zones into the middle block [j+1..i-1]",
        "recurse on [lo..j] and [i..hi] until every range has size ≤ 1",
        "done: array sorted in place",
    ],
    education: {
        intuition:
            "Partition around a pivot, but as soon as a key equal to the pivot appears, park it at the far end of the range. After the scan, slide all parked keys into the middle. The recursion then only touches keys that are strictly smaller or strictly larger, so duplicates cost nothing extra.",
        invariants: [
            "During the scan, A[lo..p-1] and A[q+1..hi] hold keys equal to the pivot.",
            "During the scan, A[p..i-1] holds keys smaller than the pivot and A[j+1..q] holds keys larger than it.",
            "After compaction, the block [j+1..i-1] is equal to the pivot and never changes again.",
        ],
        correctness:
            "The two pointers only stop on keys that are not smaller (left) and not larger (right), so exchanging them preserves the invariant that everything outside the middle is on the correct side of the pivot. Parked equal keys are swapped back to the middle at the end, leaving three contiguous regions. Recursing on the outer regions therefore sorts the whole range by induction.",
        complexityRationale:
            "Each partition scans its range once, O(n) work per level, and the median-of-three pivot keeps the recursion balanced in expectation, giving O(n log n) average time and O(log n) stack. A deliberately bad pivot sequence can still split off one element per level, which is the O(n^2) worst case. Equal keys are removed from further work, which is why few distinct keys approach O(n).",
        uses: [
            "General-purpose library sorting where duplicate keys are common",
            "Ordering records that share many equal fields, such as ties in a score",
            "Teaching how partition invariants eliminate duplicate work",
        ],
        references: [
            "J. L. Bentley and M. D. McIlroy, Engineering a Sort Function, Software: Practice and Experience, 1993",
            "CLRS, Introduction to Algorithms, Chapter 7 (Quicksort)",
        ],
        workedExample:
            "Sort [3, 1, 3, 2, 3] with pivot 3. The scan swaps 1 and 2 while the three 3s are parked at the ends. Compaction leaves [1, 2] | [3, 3, 3], and only [1, 2] is recursed into.",
    },
};

export default module;
