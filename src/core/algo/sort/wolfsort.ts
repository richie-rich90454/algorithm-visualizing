/**
 * wolfsort.ts - Wolfsort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Wolfsort is a two-phase hybrid. It first spreads the keys into 256 buckets
 * using the most significant byte of each key's offset from the minimum. That
 * single distribution pass puts the keys into coarse numeric order for almost
 * no comparison work. Each bucket is then finished with insertion sort, which
 * is cheap because every key in a bucket already shares a high byte. Finally
 * the sorted buckets are appended in increasing order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) expected, O(n^2) worst case (one bucket holds everything)
 *   Space: O(n + 256) for the buckets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the keys currently held in bucket order.
 *   - The key being distributed is GOLD (pivot).
 *   - The bucket under insertion sort is YELLOW (comparing).
 *   - Finished buckets are GREEN (sorted) and the active one is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable within a bucket because insertion sort is stable.
 *   - The distribution step never compares two keys.
 *   - Bucket order is consistent with numeric order, so concatenation is sorted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The values to display, in display order.
 * @param states Optional index to state overrides for this frame.
 * @returns Bar entities with neutral positions that the layout engine fills in.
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
 * Insertion sort a bucket in place.
 *
 * @param a The bucket.
 * @returns The number of element comparisons performed.
 */
function insertionSort(a: number[]): number {
    let comparisons = 0;
    for (let i = 1; i < a.length; i += 1) {
        const value = a[i] as number;
        let j = i - 1;
        while (j >= 0) {
            comparisons += 1;
            if ((a[j] as number) <= value) {
                break;
            }
            a[j + 1] = a[j] as number;
            j -= 1;
        }
        a[j + 1] = value;
    }
    return comparisons;
}

/**
 * The Wolfsort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [600, 45, 300, 2, 170, 24, 400, 66];

    let step = 0;
    let comparisons = 0;

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Read the array before Wolfsort starts.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, buckets: 0 },
    };
    step += 1;

    if (arr.length < 2) {
        yield {
            stepNumber: step,
            entities: makeBars(
                arr,
                new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
            ),
            edges: [],
            description: "An array of fewer than two elements is already sorted.",
            codeLineNumber: 6,
            layout: "array",
            meta: { comparisons, buckets: 0, sorted: true },
        };
        return;
    }

    const min = Math.min(...arr);
    const max = Math.max(...arr);
    const range = max - min;
    const shift = range < 256 ? 0 : 8 * Math.floor(Math.log2(range) / 8);
    const base = 2 ** shift;

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Minimum ${min}, maximum ${max}: use byte position ${shift} and 256 buckets.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { comparisons, buckets: 256, shift },
    };
    step += 1;

    const buckets: number[][] = Array.from({ length: 256 }, () => []);

    const offsetOfBucket = (target: number): number => {
        let offset = 0;
        for (let b = 0; b < target; b += 1) {
            offset += (buckets[b] as number[]).length;
        }
        return offset;
    };

    for (const value of arr) {
        const bucket = Math.min(255, Math.floor((value - min) / base));
        (buckets[bucket] as number[]).push(value);
        const display = buckets.flat();
        const placed = offsetOfBucket(bucket) + (buckets[bucket] as number[]).length - 1;
        const states = new Map<number, EntityState>([[placed, "pivot"]]);
        yield {
            stepNumber: step,
            entities: makeBars(display, states),
            edges: [],
            description: `Place ${value} in bucket ${bucket} by its most significant byte.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { comparisons, buckets: 256, shift },
        };
        step += 1;
    }

    let processed = 0;
    for (let b = 0; b < 256; b += 1) {
        const bucket = buckets[b] as number[];
        if (bucket.length === 0) {
            continue;
        }

        const start = offsetOfBucket(b);
        {
            const states = new Map<number, EntityState>();
            for (let i = start; i < start + bucket.length; i += 1) {
                states.set(i, "comparing");
            }
            for (let i = 0; i < processed; i += 1) {
                states.set(i, "sorted");
            }
            yield {
                stepNumber: step,
                entities: makeBars(buckets.flat(), states),
                edges: [],
                description: `Visit bucket ${b} holding ${bucket.length} key(s).`,
                codeLineNumber: 3,
                layout: "array",
                meta: { comparisons, buckets: bucket.length, shift },
            };
            step += 1;
        }

        comparisons += insertionSort(bucket);

        {
            const states = new Map<number, EntityState>();
            for (let i = start; i < start + bucket.length; i += 1) {
                states.set(i, "highlight");
            }
            yield {
                stepNumber: step,
                entities: makeBars(buckets.flat(), states),
                edges: [],
                description: `Insertion sort bucket ${b} into order with ${comparisons} comparisons so far.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { comparisons, buckets: bucket.length, shift },
            };
            step += 1;
        }

        processed += bucket.length;

        {
            const states = new Map<number, EntityState>();
            for (let i = 0; i < processed; i += 1) {
                states.set(i, "sorted");
            }
            yield {
                stepNumber: step,
                entities: makeBars(buckets.flat(), states),
                edges: [],
                description: `Append bucket ${b}; the first ${processed} keys are final.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { comparisons, buckets: bucket.length, shift },
            };
            step += 1;
        }
    }

    const sorted = buckets.flat();
    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < sorted.length; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeBars(sorted, finalStates),
        edges: [],
        description: `Done: all buckets appended after ${comparisons} comparisons.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { comparisons, buckets: 256, sorted: true },
    };
}

/** The Wolfsort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "wolfsort",
    name: "Wolfsort",
    category: "sorting",
    complexity: { time: "O(n log n) expected", space: "O(n)" },
    defaultInput: [600, 45, 300, 2, 170, 24, 400, 66],
    visualType: "array",
    run,
    pseudocode: [
        "read the array and find its minimum and maximum",
        "create 256 empty buckets",
        "distribute each key into bucket (key - min) >> shift",
        "for each bucket in increasing bucket order:",
        "    insertion sort the bucket",
        "    append the bucket to the output",
        "done: the output is sorted",
    ],
    education: {
        intuition:
            "Wolfsort is a two-phase hybrid. It first spreads the keys into 256 buckets by the most significant byte of their offset from the minimum, a cheap distribution step that puts the keys into coarse order. Each bucket is then finished with insertion sort, which is fast because the bucket already holds keys that share a high byte.",
        invariants: [
            "Every key in bucket b is smaller than every key in bucket b+1.",
            "A bucket is fully sorted before it is appended to the output.",
            "The appended prefix is sorted and no larger than any unprocessed key.",
        ],
        correctness:
            "The distribution places a key in the bucket given by its most significant byte, so bucket order is a coarse order consistent with numeric order. Insertion sort orders each bucket exactly. Appending buckets in increasing order therefore yields a globally sorted array.",
        complexityRationale:
            "Distribution is one pass over n keys plus 256 buckets, O(n + 256). With evenly spread keys each bucket holds about n/256 keys, and insertion sorting all buckets costs O(n^2 / 256) in the worst case and O(n log n) expected overall. If every key shares a byte, the whole input lands in one bucket and insertion sort is O(n^2). The buckets hold n keys in total, so O(n) auxiliary space.",
        uses: [
            "Sorting integer keys with a wide value range",
            "A distribution front end that shrinks the comparison problem",
            "Teaching how bucketing trades memory for fewer comparisons",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.5 (Distribution Sorting)",
            "Sedgewick, Algorithms, Chapter 10 (Radix Sorting)",
        ],
        workedExample:
            "For [600, 45, 300, 2, 170, 24, 400, 66] the minimum is 2 and the shift is 8. Dividing offsets by 256 gives bucket 0 = [45, 2, 170, 24, 66], bucket 1 = [300, 400], bucket 2 = [600]. Insertion sorting each and concatenating gives [2, 24, 45, 66, 170, 300, 400, 600].",
    },
};

export default module;
