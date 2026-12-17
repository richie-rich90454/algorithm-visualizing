/**
 * histogram-sort.ts - Histogram Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A distribution sort for parallel machines, often called SPLASH sort. It
 * samples the data, sorts the sample, and derives splitters that cut the value
 * range into buckets of roughly equal size. A counting pass then measures each
 * bucket exactly, a prefix sum turns the counts into final slot ranges, and a
 * second pass drops every value directly into its bucket slot. Each bucket is
 * finished with insertion sort.
 *
 * The counting pass is what separates it from a plain samplesort: the exact
 * bucket sizes are known before anything moves, so placement needs no
 * overflow buffers or recursive partitioning.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) expected - sampling, counting, placement, bucket sorts
 *   Space: O(n) for the placement buffer and the sample
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sampled elements are PINK (highlight).
 *   - Bucket boundaries and counts are reported in the caption.
 *   - Placed values are YELLOW (comparing) until their bucket is sorted.
 *   - Sorted buckets are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [7, 3, 9, 1, 5, 8, 2, 6, 4, 0];
    const n = arr.length;

    let step = 0;
    let bucketComparisons = 0;
    let placements = 0;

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
        meta: { bucketComparisons, placements, ...extra },
    });

    yield frame(new Map(), "Start with the unsorted array and estimate the bucket layout.", 0);
    step += 1;

    if (n <= 1) {
        yield frame(
            new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
            "Zero or one value is already sorted.",
            6,
        );
        return;
    }

    const bucketCount = Math.max(1, Math.floor(Math.sqrt(n)));
    const sampleCount = Math.min(n, Math.max(bucketCount, Math.floor(Math.sqrt(n))));
    const sampleIndices: number[] = [];
    for (let s = 0; s < sampleCount; s += 1) {
        sampleIndices.push(Math.min(n - 1, Math.floor(((s + 0.5) * n) / sampleCount)));
    }
    const samples = sampleIndices.map((index) => arr[index] as number).sort((a, b) => a - b);

    yield frame(
        new Map(sampleIndices.map((index) => [index, "highlight"] as [number, EntityState])),
        `Sample ${sampleCount} evenly spaced values and sort them: ${samples.join(", ")}.`,
        1,
    );
    step += 1;

    const splitters: number[] = [];
    for (let b = 1; b < bucketCount; b += 1) {
        splitters.push(
            samples[
                Math.min(samples.length - 1, Math.floor((b * samples.length) / bucketCount))
            ] as number,
        );
    }

    const bucketOf = (value: number): number => {
        let bucket = 0;
        for (const splitter of splitters) {
            bucketComparisons += 1;
            if (value > splitter) {
                bucket += 1;
            } else {
                break;
            }
        }
        return bucket;
    };

    const splitterStates = new Map<number, EntityState>();
    for (let index = 0; index < n; index += 1) {
        if (splitters.includes(arr[index] as number)) {
            splitterStates.set(index, "pivot");
        }
    }
    yield frame(
        splitterStates,
        splitters.length === 0
            ? "Only one bucket is needed."
            : `Splitters at ${splitters.join(", ")} define ${bucketCount} buckets.`,
        2,
    );
    step += 1;

    const counts = new Array<number>(bucketCount).fill(0);
    for (const value of arr) {
        const bucket = bucketOf(value);
        counts[bucket] = (counts[bucket] as number) + 1;
    }
    yield frame(new Map(), `Count each bucket: ${counts.join(", ")}.`, 3, {
        counts: counts.join(","),
    });
    step += 1;

    const offsets = new Array<number>(bucketCount).fill(0);
    for (let b = 1; b < bucketCount; b += 1) {
        offsets[b] = (offsets[b - 1] as number) + (counts[b - 1] as number);
    }
    const cursor = [...offsets];
    const placed = new Array<number>(n);
    for (const value of arr) {
        const bucket = bucketOf(value);
        const slot = cursor[bucket] as number;
        placed[slot] = value;
        cursor[bucket] = slot + 1;
        placements += 1;
    }
    for (let index = 0; index < n; index += 1) {
        arr[index] = placed[index] as number;
    }

    yield frame(
        new Map(arr.map((_, index) => [index, "comparing"] as [number, EntityState])),
        "Place every value into its bucket's next free slot using the prefix sums.",
        4,
        { counts: counts.join(",") },
    );
    step += 1;

    for (let b = 0; b < bucketCount; b += 1) {
        const start = offsets[b] as number;
        const end = start + (counts[b] as number);
        for (let i = start + 1; i < end; i += 1) {
            const key = arr[i] as number;
            let j = i - 1;
            while (j >= start && (arr[j] as number) > key) {
                arr[j + 1] = arr[j] as number;
                j -= 1;
            }
            arr[j + 1] = key;
        }
        const states = new Map<number, EntityState>();
        for (let index = start; index < end; index += 1) {
            states.set(index, "sorted");
        }
        yield frame(states, `Bucket ${b} over [${start}..${end}) sorted with insertion sort.`, 5);
        step += 1;
    }

    yield frame(
        new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Done: ${bucketComparisons} bucket tests and ${placements} placements produced a sorted array.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Split the value range with splitters taken from a sorted sample, so each bucket should hold about the same number of values. Count the buckets first, turn the counts into slot ranges with a prefix sum, then scatter every value straight to its final bucket slot. Sorting the small buckets finishes the job.",
        invariants: [
            "Every value in bucket b is at most every value in bucket b+1.",
            "The prefix sums equal the number of values in all earlier buckets.",
            "The placement pass writes each value exactly once and fills every slot.",
        ],
        correctness:
            "Splitters are sorted, so a value assigned to bucket b is less than or equal to every value assigned to a later bucket. After placement, concatenating the buckets is therefore sorted as soon as each bucket is sorted internally. The counts and prefix sums guarantee that bucket ranges are disjoint and cover all n slots, so no value is lost or overwritten.",
        complexityRationale:
            "Sampling and sorting the sample costs O(sqrt(n) log n). Counting and placement are O(n) with a constant number of splitter tests. Bucket sizes are O(sqrt(n)) expected, so sorting all buckets costs O(n) expected. The total is O(n log n) dominated by the sample sort in the worst case, with O(n) extra space for the placement buffer.",
        uses: [
            "Parallel distribution sorting on shared-memory machines",
            "Sorting large numeric data sets with predictable bucket sizes",
            "Teaching the difference between recursive samplesort and counted placement",
        ],
        references: [
            "Ranka, Kuszmaul, and Won, Histogram Sort (SPLASH), Proceedings of the 1993 ACM Symposium on Parallel Algorithms",
            "Shi and Schaeffer, Sorting on a parallel machine with histogram sort, 1992",
        ],
        workedExample:
            "For [7, 3, 9, 1, 5, 8, 2, 6, 4, 0] with three buckets, the sorted sample might yield splitters 3 and 6. Bucket 0 gets 0, 1, 2, 3, bucket 1 gets 4, 5, 6, and bucket 2 gets 7, 8, 9. Each bucket is already small, and insertion sort finishes them.",
    },
    id: "histogram-sort",
    name: "Histogram Sort",
    category: "sorting",
    complexity: { time: "O(n log n) expected", space: "O(n)" },
    defaultInput: [7, 3, 9, 1, 5, 8, 2, 6, 4, 0],
    visualType: "array",
    run,
    pseudocode: [
        "start with the unsorted array",
        "pick evenly spaced samples and sort them",
        "choose splitters between consecutive samples",
        "count how many values fall in each bucket",
        "place each value at its bucket's next free slot",
        "sort every bucket with insertion sort",
        "done: concatenating the sorted buckets is sorted",
    ],
};

export default module;
