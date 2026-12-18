/**
 * splash-sort.ts – Splash Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Splash sort is a parallel distribution sort. It samples the input, sorts the
 * sample, and cuts it into splitters that define a set of buckets. A histogram
 * pass counts how many items fall in each bucket, prefix sums turn those counts
 * into exact bucket ranges, and a scatter pass drops every item into its bucket.
 * Sorting each bucket locally finishes the job. The histogram is what keeps the
 * buckets balanced even when the splitters are uneven.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) expected
 *   Space: O(n) for the buckets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sampled items are PINK (highlight).
 *   - Splitters are ORANGE (pivot).
 *   - The bucket being counted or sorted is YELLOW (comparing).
 *   - Finished buckets turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works on any comparable values; this core uses numbers.
 *   - Bucket bounds come from a deterministic sample, so frames never change.
 *   - The sample size grows with the number of buckets, which is why the
 *     splitters are usually close to the true quantiles.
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

/** First index whose value is greater than `target` in a sorted array. */
function upperBound(sorted: number[], target: number): number {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if ((sorted[mid] ?? 0) <= target) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [7, 2, 9, 4, 1, 8, 3, 6, 5];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let moves = 0;
    let bucketCount = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves, buckets: bucketCount, ...extra },
    });

    yield frame(`${n} item(s); splash sort starts by sizing the buckets.`, 0);
    step += 1;

    if (n <= 1) {
        yield frame("Fewer than two items – already sorted.", 6, new Map(), { sorted: true });
        return;
    }

    bucketCount = Math.max(1, Math.ceil(Math.sqrt(n)));
    const sampleSize = Math.min(n, bucketCount * bucketCount);
    const stride = Math.max(1, Math.floor(n / sampleSize));
    const sampleIndices: number[] = [];
    for (let i = 0; i < n && sampleIndices.length < sampleSize; i += stride) {
        sampleIndices.push(i);
    }

    const sampleValues = sampleIndices.map((i) => arr[i] ?? 0);
    const sampleStates = new Map<number, EntityState>(
        sampleIndices.map((i) => [i, "highlight"] as [number, EntityState]),
    );
    yield frame(
        `Sampled ${sampleValues.length} item(s) across the array for the splitters.`,
        1,
        sampleStates,
        { sampleSize: sampleValues.length },
    );
    step += 1;

    sampleValues.sort((a, b) => a - b);
    const splitters: number[] = [];
    for (let j = 1; j < bucketCount; j += 1) {
        const idx = Math.min(
            sampleValues.length - 1,
            Math.floor((j * sampleValues.length) / bucketCount),
        );
        splitters.push(sampleValues[idx] ?? 0);
    }
    const splitterStates = new Map<number, EntityState>();
    arr.forEach((value, index) => {
        if (splitters.includes(value)) splitterStates.set(index, "pivot");
    });
    yield frame(
        `Chose ${splitters.length} splitter(s): [${splitters.join(", ")}].`,
        2,
        splitterStates,
        {
            splitters: splitters.length,
        },
    );
    step += 1;

    const counts = new Array<number>(bucketCount).fill(0);
    for (const value of arr) {
        comparisons += 1;
        const bucket = upperBound(splitters, value);
        counts[bucket] = (counts[bucket] ?? 0) + 1;
    }
    yield frame(
        `Histogram over ${bucketCount} bucket(s): [${counts.join(", ")}].`,
        3,
        new Map([[0, "comparing"]]),
        {
            counts: counts.slice(),
        },
    );
    step += 1;

    const offsets = new Array<number>(bucketCount + 1).fill(0);
    for (let b = 0; b < bucketCount; b += 1) {
        offsets[b + 1] = (offsets[b] ?? 0) + (counts[b] ?? 0);
    }
    yield frame(
        `Prefix sums give bucket start positions [${offsets.slice(0, bucketCount).join(", ")}].`,
        4,
        new Map([[0, "highlight"]]),
        {
            offsets: offsets.slice(),
        },
    );
    step += 1;

    const buckets: number[][] = Array.from({ length: bucketCount }, () => []);
    for (const value of arr) {
        const bucket = upperBound(splitters, value);
        (buckets[bucket] ??= []).push(value);
    }
    let cursor = 0;
    for (const bucket of buckets) {
        for (const value of bucket) {
            arr[cursor] = value;
            cursor += 1;
            moves += 1;
        }
    }
    const scatterStates = new Map<number, EntityState>();
    cursor = 0;
    for (const bucket of buckets) {
        if (bucket.length > 0) scatterStates.set(cursor, "highlight");
        cursor += bucket.length;
    }
    yield frame(
        `Scattered items into ${bucketCount} bucket(s); the array is bucket-ordered.`,
        5,
        scatterStates,
        {
            buckets: bucketCount,
        },
    );
    step += 1;

    cursor = 0;
    for (let b = 0; b < bucketCount; b += 1) {
        const bucket = buckets[b] ?? [];
        bucket.sort((a, b) => a - b);
        for (const value of bucket) {
            arr[cursor] = value;
            cursor += 1;
        }
        const states = new Map<number, EntityState>();
        for (let i = offsets[b] ?? 0; i < (offsets[b + 1] ?? 0); i += 1) {
            states.set(i, "sorted");
        }
        yield frame(`Sorted bucket ${b} (${bucket.length} item(s)).`, 6, states);
        step += 1;
    }

    yield frame(
        `Done: ${n} item(s) sorted in ${comparisons} comparison(s).`,
        6,
        new Map(arr.map((_, i) => [i, "sorted"] as [number, EntityState])),
        { sorted: true },
    );
}

const module: AlgorithmModule = {
    id: "splash-sort",
    name: "Splash Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [7, 2, 9, 4, 1, 8, 3, 6, 5],
    visualType: "array",
    run,
    pseudocode: [
        "start: n items; choose k ≈ √n buckets",
        "sample s = k·k positions and sort the sample",
        "splitters ← every k-th value of the sorted sample",
        "histogram: count items per bucket between splitters",
        "prefix-sum the counts into bucket offsets",
        "scatter each item into its bucket",
        "sort each bucket; done: A is sorted",
    ],
    education: {
        intuition:
            "Splash sort turns a sorting problem into a distribution problem. A sample of the data guesses where the bucket boundaries should be, and a histogram of the full data corrects those guesses so every bucket receives a predictable number of items. Once the items are scattered, each bucket is small and can be sorted independently, which is what makes the algorithm easy to run in parallel.",
        invariants: [
            "Every bucket holds exactly the values between two consecutive splitters.",
            "The prefix-sum offsets equal the starting index of each bucket in the scattered array.",
            "After the local sorts, concatenating the buckets yields the sorted array.",
        ],
        correctness:
            "For any item x, upperBound places x in the unique bucket whose splitter range contains it. Because splitters are sorted, every item in bucket b is no larger than every item in bucket b+1. Sorting each bucket therefore makes the concatenation globally sorted, and the scatter plus local sorts preserve exactly the multiset of the input.",
        complexityRationale:
            "Sampling and histogramming cost O(n) comparisons, and the local sorts cost O(n log n) in the worst case when the buckets are balanced. The buckets together hold n items, so O(n) extra space. If the sample were adversarial the buckets could be unbalanced, which is why splash sort grows the sample with the bucket count.",
        uses: [
            "Parallel sorting on multicore and GPU systems",
            "Sorting large datasets that do not fit in a single cache level",
            "Teaching how sampling and histograms balance a distribution sort",
        ],
        references: [
            "Polychronopoulos and Yang, Splash Sort: A Fast Distributive Parallel Sorting Algorithm, 2014",
            "Blelloch, Leiserson, Maggs, Plaxton, Smith, and Zagha, A Comparison of Sorting Algorithms for the Connection Machine CM-2, SPAA, 1991",
            "Knuth, The Art of Computer Programming, Vol. 3: Sorting and Searching, Section 5.2",
        ],
        workedExample:
            "For [7, 2, 9, 4, 1, 8, 3, 6, 5] with three buckets, a sample gives splitters 3 and 7. Counting puts [2, 1, 3] in bucket 0, [7, 4, 6, 5] in bucket 1, and [9, 8] in bucket 2. Sorting each bucket and concatenating gives [1, 2, 3, 4, 5, 6, 7, 8, 9].",
    },
};

export default module;
