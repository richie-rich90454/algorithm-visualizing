/**
 * bucket-sort.ts – Bucket Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bucket sort distributes values into a fixed number of ordered buckets by
 * range, sorts each bucket individually (here with insertion sort), and then
 * concatenates the buckets in order. When values are distributed uniformly,
 * each bucket holds roughly the same number of elements, so the per-bucket
 * sorts are cheap and the whole process approaches linear time.
 *
 * This version works on floating-point values in [0, 1) using the classic
 * textbook formulation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) average (uniform distribution), O(n²) worst (all values in
 *          one bucket)
 *   Space: O(n) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Values being dropped into a bucket are YELLOW (comparing); the target
 *     bucket number is announced in the caption.
 *   - The final concatenated array turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable if the per-bucket sort is stable (insertion sort is).
 *   - Shines when input is uniformly distributed across the value range.
 *   - Not a comparison sort; avoids the O(n log n) lower bound on average.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of buckets to distribute the values into. */
const BUCKET_COUNT = 5;

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with placeholder positions.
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
 * The Bucket Sort generator.
 *
 * @param input The array of numbers (in [0, 1)) to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [0.42, 0.32, 0.67, 0.1, 0.55, 0.83, 0.24, 0.71];

    let step = 0;

    // Frame 0: the untouched initial state.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array of floats in [0, 1) – bucket sort will distribute them.",
        codeLineNumber: 0,
        layout: "array",
        meta: { buckets: BUCKET_COUNT },
    };
    step += 1;

    if (arr.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map()),
            edges: [],
            description: "Empty array – already sorted.",
            codeLineNumber: 4,
            layout: "array",
            meta: { buckets: BUCKET_COUNT },
        };
        return;
    }

    // ------------------------------------------------------------------
    // Phase 1: distribute every value into its range bucket.
    // Bucket i holds values in [i/n, (i+1)/n).
    // ------------------------------------------------------------------
    const buckets: number[][] = Array.from({ length: BUCKET_COUNT }, () => []);

    for (let i = 0; i < arr.length; i += 1) {
        const value = arr[i];
        if (value === undefined) {
            continue;
        }

        // Clamp the bucket index to avoid overflow at exactly 1.0 (and to
        // keep out-of-range values sortable instead of dropping them).
        const bucketIndex = Math.max(
            0,
            Math.min(BUCKET_COUNT - 1, Math.floor(value * BUCKET_COUNT)),
        );
        (buckets[bucketIndex] ?? []).push(value);

        // Only the value being distributed is marked – the bucket index is
        // not a bar position, so it must not highlight a data bar.
        const fillStates = new Map<number, EntityState>([[i, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, fillStates),
            edges: [],
            description: `${value} dropped into bucket ${bucketIndex} (range [${bucketIndex}/${BUCKET_COUNT}, ${bucketIndex + 1}/${BUCKET_COUNT})).`,
            codeLineNumber: 1,
            layout: "array",
            meta: { buckets: BUCKET_COUNT },
        };
        step += 1;
    }

    // ------------------------------------------------------------------
    // Phase 2: sort each bucket individually with insertion sort, then
    // concatenate the buckets back into the array in bucket order.
    // ------------------------------------------------------------------
    const sorted: number[] = [];

    for (let b = 0; b < BUCKET_COUNT; b += 1) {
        const bucket = buckets[b] ?? [];

        // Insertion sort inside the bucket (small buckets → nearly free).
        for (let i = 1; i < bucket.length; i += 1) {
            const key = bucket[i];
            if (key === undefined) {
                continue;
            }
            let j = i - 1;
            while (j >= 0) {
                const left = bucket[j];
                if (left === undefined || left <= key) {
                    break;
                }
                bucket[j + 1] = left;
                j -= 1;
            }
            bucket[j + 1] = key;
        }

        const bucketStates = new Map<number, EntityState>();
        for (let i = 0; i < bucket.length; i += 1) bucketStates.set(sorted.length + i, "highlight");
        yield {
            stepNumber: step,
            entities: makeBars([...sorted, ...bucket], bucketStates),
            edges: [],
            description: `Bucket ${b} sorted internally with insertion sort.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { bucket: b },
        };
        step += 1;

        // Append the sorted bucket to the running output.
        for (const value of bucket) {
            sorted.push(value);
        }

        yield {
            stepNumber: step,
            entities: makeBars(sorted.length ? [...sorted, ...arr.slice(sorted.length)] : arr),
            edges: [],
            description: `Bucket ${b} sorted – appended ${bucket.length} element(s).`,
            codeLineNumber: 3,
            layout: "array",
            meta: { bucket: b },
        };
        step += 1;
    }

    // Copy the concatenated result back into the working array.
    for (let i = 0; i < arr.length; i += 1) {
        arr[i] = sorted[i] ?? 0;
    }

    // Final frame: the entire array is green and fully sorted.
    const sortedStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield {
        stepNumber: step,
        entities: makeBars(arr, sortedStates),
        edges: [],
        description: `Array sorted by distributing into ${BUCKET_COUNT} buckets.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { buckets: BUCKET_COUNT },
    };
}

/** The Bucket Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Bucket sort spreads values into ordered buckets by range, sorts each bucket, then concatenates them. With values uniformly spread over [0, 1), buckets fill evenly and the per-bucket sorts are tiny. It is the classic distribution sort that beats the comparison bound on average.",
        invariants: [
            "Every value lands in the bucket whose range contains it, and buckets are ordered by range.",
            "Elements within a bucket keep their original relative order when the bucket sort is stable.",
        ],
        correctness:
            "All values in an earlier bucket are smaller than all values in a later bucket, so concatenating sorted buckets yields a globally sorted sequence. Sorting each bucket correctly orders the values inside that range.",
        complexityRationale:
            "With n values and roughly n buckets under a uniform distribution, each bucket holds O(1) values, so insertion sorting all buckets costs O(n) total; a skewed distribution degenerates to O(n^2). The buckets and output array use O(n) space.",
        uses: [
            "Sorting uniformly distributed floating-point values",
            "Histogram equalization and graphics pipelines",
            "Preprocessing for radix-style distributions",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 8",
            "Sedgewick and Wayne, Algorithms, Section 5.2",
        ],
        workedExample:
            "For [0.42, 0.32, 0.67, 0.10] with ten buckets, values fall into buckets 4, 3, 6, and 1. Each bucket holds one value; reading buckets in order gives [0.10, 0.32, 0.42, 0.67].",
    },
    id: "bucket-sort",
    name: "Bucket Sort",
    category: "sorting",
    complexity: { time: "O(n) average", space: "O(n)" },
    // Uniformly-ish spread floats make every bucket visibly busy.
    defaultInput: [0.42, 0.32, 0.67, 0.1, 0.55, 0.83, 0.24, 0.71],
    visualType: "array",
    run,
    pseudocode: [
        "start with n empty buckets covering [0, 1)",
        "for each x in A: drop x into bucket floor(x * n)",
        "sort each bucket with insertion sort",
        "concatenate buckets 0..n-1 back into A",
        "done: array is fully sorted",
    ],
};

export default module;
