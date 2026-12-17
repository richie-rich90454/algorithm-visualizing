/**
 * distributive-partitioning-sort.ts - Distributive Partitioning Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Distributive partitioning sort is a bucket sort that chooses its buckets
 * from the data instead of from a fixed range. For a segment it finds the
 * minimum, the median, and the maximum, then lays half of its buckets over
 * the lower interval and half over the upper interval by linear
 * interpolation. Elements equal to the median get a bucket of their own.
 * Every bucket is written back contiguously and the non-uniform ones are
 * processed recursively. Because each bucket covers a disjoint slice of the
 * value range, the recursion only has to finish small, narrow problems.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) expected for well-spread keys, O(n^2) worst case
 *   Space: O(n) for the bucket buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The segment being partitioned is PINK (highlight).
 *   - Values equal to the median are YELLOW (pivot).
 *   - Buckets that still need work are YELLOW (comparing); finished ones
 *     turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not in place: each level allocates bucket lists for the active segment.
 *   - Stable within a bucket because elements are appended in input order.
 *   - Adaptive: clustered keys produce narrow buckets and shallow recursion.
 *   - Works on signed numbers and duplicates without special cases.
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

/** Hoare quickselect on a copy; returns the k-th smallest value. */
function selectKth(values: number[], k: number): number {
    const a = [...values];
    let lo = 0;
    let hi = a.length - 1;
    while (lo < hi) {
        const pivot = a[(lo + hi) >> 1] as number;
        let i = lo;
        let j = hi;
        while (i <= j) {
            while ((a[i] as number) < pivot) i += 1;
            while ((a[j] as number) > pivot) j -= 1;
            if (i <= j) {
                const t = a[i] as number;
                a[i] = a[j] as number;
                a[j] = t;
                i += 1;
                j -= 1;
            }
        }
        if (k <= j) hi = j;
        else if (k >= i) lo = i;
        else break;
    }
    return a[k] as number;
}

interface Scatter {
    buckets: number[][];
    half: number;
}

function scatterSegment(
    arr: number[],
    lo: number,
    hi: number,
    median: number,
    min: number,
    max: number,
): Scatter {
    const half = Math.max(1, Math.floor((hi - lo) / 2));
    const buckets: number[][] = Array.from({ length: half * 2 + 1 }, () => []);
    for (let i = lo; i < hi; i += 1) {
        const v = arr[i] as number;
        let b: number;
        if (v < median) {
            const span = median - min;
            b = span <= 0 ? 0 : Math.min(half - 1, Math.floor(((v - min) / span) * half));
        } else if (v > median) {
            const span = max - median;
            b =
                span <= 0
                    ? half + 1
                    : half + 1 + Math.min(half - 1, Math.floor(((v - median) / span) * half));
        } else {
            b = half;
        }
        (buckets[b] as number[]).push(v);
    }
    return { buckets, half };
}

function writeBuckets(arr: number[], lo: number, scatter: Scatter): Array<[number, number]> {
    let write = lo;
    const pending: Array<[number, number]> = [];
    for (const bucket of scatter.buckets) {
        const start = write;
        for (const v of bucket) arr[write++] = v;
        if (write - start > 1) pending.push([start, write]);
    }
    return pending;
}

/** Reference implementation used by the tests. */
export function distributivePartitioningValues(values: number[]): number[] {
    const a = [...values];
    const stack: Array<[number, number]> = [[0, a.length]];
    while (stack.length > 0) {
        const [lo, hi] = stack.pop() as [number, number];
        const length = hi - lo;
        if (length <= 1) continue;
        let min = Infinity;
        let max = -Infinity;
        for (let i = lo; i < hi; i += 1) {
            const v = a[i] as number;
            if (v < min) min = v;
            if (v > max) max = v;
        }
        if (min === max) continue;
        const median = selectKth(a.slice(lo, hi), Math.floor(length / 2));
        const scatter = scatterSegment(a, lo, hi, median, min, max);
        const pending = writeBuckets(a, lo, scatter);
        for (let i = pending.length - 1; i >= 0; i -= 1) stack.push(pending[i] as [number, number]);
    }
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [29, 14, 35, 8, 21, 42, 3, 17, 30, 11];
    let step = 0;
    let distributions = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { distributions, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(
        new Map(),
        "Distributive partitioning starts with the whole array as one segment.",
        0,
    );
    if (arr.length === 0) {
        yield emit(new Map(), "Empty array - there is nothing to distribute.", 6);
        return;
    }

    const stack: Array<[number, number]> = [[0, arr.length]];
    while (stack.length > 0) {
        const [lo, hi] = stack.pop() as [number, number];
        const length = hi - lo;
        if (length <= 1) continue;
        let min = Infinity;
        let max = -Infinity;
        for (let i = lo; i < hi; i += 1) {
            const v = arr[i] as number;
            if (v < min) min = v;
            if (v > max) max = v;
        }
        if (min === max) continue;

        const segmentStates = new Map<number, EntityState>();
        for (let i = lo; i < hi; i += 1) segmentStates.set(i, "highlight");
        yield emit(segmentStates, `Segment [${lo}, ${hi}) holds ${length} values.`, 1, {
            segmentStart: lo,
            segmentEnd: hi,
        });

        const median = selectKth(arr.slice(lo, hi), Math.floor(length / 2));
        const medianStates = new Map<number, EntityState>();
        for (let i = lo; i < hi; i += 1)
            if ((arr[i] as number) === median) medianStates.set(i, "pivot");
        yield emit(medianStates, `Minimum ${min}, median ${median}, maximum ${max}.`, 2, {
            min,
            median,
            max,
        });

        const half = Math.max(1, Math.floor(length / 2));
        yield emit(
            segmentStates,
            `${half} lower and ${half} upper buckets interpolate between the extremes, split at the median.`,
            3,
            { bucketCount: half * 2 + 1 },
        );

        const scatter = scatterSegment(arr, lo, hi, median, min, max);
        yield emit(
            segmentStates,
            `Scattered into buckets sized ${scatter.buckets.map((bucket) => bucket.length).join(", ")}.`,
            4,
            { bucketCount: scatter.buckets.length },
        );

        const pending = writeBuckets(arr, lo, scatter);
        distributions += 1;
        const compactedStates = new Map<number, EntityState>();
        for (const [start, end] of pending) {
            for (let i = start; i < end; i += 1) compactedStates.set(i, "comparing");
        }
        yield emit(compactedStates, `Compacted the nonempty buckets back into [${lo}, ${hi}).`, 5, {
            pending: pending.length,
        });

        const recurseStates = new Map<number, EntityState>();
        for (let i = lo; i < hi; i += 1) recurseStates.set(i, "sorted");
        for (const [start, end] of pending) {
            for (let i = start; i < end; i += 1) recurseStates.set(i, "comparing");
        }
        yield emit(
            recurseStates,
            `${pending.length} bucket(s) still hold more than one value and go back on the stack.`,
            6,
            { pending: pending.length },
        );

        for (let i = pending.length - 1; i >= 0; i -= 1) stack.push(pending[i] as [number, number]);
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < arr.length; i += 1) done.set(i, "sorted");
    yield emit(done, `Sorted: ${arr.join(", ")}.`, 6);
}

const module: AlgorithmModule = {
    id: "distributive-partitioning-sort",
    name: "Distributive Partitioning Sort",
    category: "sorting",
    complexity: { time: "O(n log n) expected", space: "O(n)" },
    defaultInput: [29, 14, 35, 8, 21, 42, 3, 17, 30, 11],
    visualType: "array",
    run,
    pseudocode: [
        "start with the whole array as one segment",
        "for each segment with more than one distinct value:",
        "find its minimum, median, and maximum",
        "split the range at the median into lower and upper interpolation buckets",
        "scatter every element into the bucket its value maps to",
        "compact the nonempty buckets back into the array",
        "recurse on each bucket; done when every bucket is uniform",
    ],
    education: {
        intuition:
            "Bucket sort is only as good as its guess at the key distribution. This algorithm makes the guess from the data itself: the median divides the segment in half by count, and linear interpolation divides each half into buckets that are roughly equally populated. Narrow, crowded buckets are handed back to the same procedure, so clustered input never overflows a single bucket for long.",
        invariants: [
            "Every bucket covers a value interval disjoint from and ordered before the next bucket.",
            "The multiset of values is unchanged after scattering and compacting.",
            "Recursion only ever sees a bucket whose value range is strictly smaller than its parent's.",
        ],
        correctness:
            "The lower buckets only receive values below the median, the middle bucket only the median, and the upper buckets only values above it, so concatenating buckets in index order cannot move a larger value before a smaller one. Recursing on a bucket cannot break that order because buckets occupy contiguous ranges. A bucket that is uniform stops, and every other bucket has a strictly smaller range than its parent, so the process terminates with every position in its final bucket.",
        complexityRationale:
            "Scattering a segment of length m costs O(m) plus O(m) expected for the median selection. If the interpolation spreads values evenly, a level of recursion touches n values in total and the ranges shrink geometrically, giving O(n log n) expected. Adversarial clustering can leave almost all values in one bucket, in which case the ranges shrink by a single element at a time and the worst case is O(n^2). Bucket buffers hold one copy of the active segment, so space is O(n).",
        uses: [
            "Sorting numeric keys whose distribution is unknown but roughly continuous",
            "Teaching interpolation-based distribution sorting",
            "A comparison-sort fallback when radix sorting is impractical",
        ],
        references: [
            "Dobosiewicz, Sorting by Distributive Partitioning, Information Processing Letters 7(1), 1978",
            "NIST Dictionary of Algorithms and Data Structures, distributive partitioning sort",
            "CLRS, Introduction to Algorithms, Chapter 8 (bucket sort)",
        ],
        workedExample:
            "For [29, 14, 35, 8, 21, 42, 3, 17, 30, 11] the first segment has minimum 3, maximum 42, and median 21. The five lower buckets cover [3, 21) and the five upper buckets cover (21, 42]; 29 and 35 land near the top of the upper half while 8 and 11 land near the bottom of the lower half. After compacting, each bucket holds only a few values and the recursion finishes them.",
    },
};

export default module;
