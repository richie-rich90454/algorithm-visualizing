/**
 * maximum-gap.ts - Maximum Gap by Bucket Pigeonhole
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given n numbers, find the largest difference between two successive values
 * in sorted order. Sorting solves it, but the bucket method runs in linear
 * time: spread [min, max] over n + 1 equal-width buckets and remember only the
 * smallest and largest value that lands in each. If two neighboring values
 * shared a bucket, their gap would be smaller than the bucket width, yet with
 * n values in n + 1 buckets some bucket is empty, so the true maximum gap must
 * cross an empty bucket. Comparing the max of each nonempty bucket with the
 * min of the next nonempty bucket finds it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) expected - one pass to place, one pass to scan
 *   Space: O(n) for the bucket bounds
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value being placed is YELLOW (comparing).
 *   - Values inside the bucket being scanned are PINK (highlight).
 *   - The two values that span the best gap so far are PURPLE (pivot) and
 *     RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Duplicates are allowed and collapse into the same bucket bounds.
 *   - Fewer than two values report a gap of 0.
 *   - Equal values make the width zero; every value then uses bucket 0.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [3, 6, 9, 1];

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
 * The Maximum Gap generator.
 *
 * @param input The array of numbers.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const values: number[] = source
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.trunc(value));

    let step = 0;
    let maxGap = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState>,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { maxGap, ...extra },
    });

    yield frame("Maximum gap starts with the raw values.", 0, new Map());
    step += 1;

    const n = values.length;
    if (n < 2) {
        if (n === 1) {
            yield frame(
                `Only one value (${values[0]}); the range is a single point.`,
                1,
                new Map([[0, "highlight"]]),
                { min: values[0] as number, max: values[0] as number },
            );
            step += 1;
        }
        yield frame("Done: fewer than two values, so the maximum gap is 0.", 6, new Map(), {
            gapCount: 0,
        });
        return;
    }

    let min = values[0] as number;
    let max = values[0] as number;
    for (const value of values) {
        if (value < min) min = value;
        if (value > max) max = value;
    }
    yield frame(
        `Minimum is ${min} and maximum is ${max}.`,
        1,
        new Map<number, EntityState>([
            [values.indexOf(min), "pivot"],
            [values.indexOf(max), "comparing"],
        ]),
        { min, max },
    );
    step += 1;

    const width = (max - min) / (n + 1);
    yield frame(
        `Dividing [${min}, ${max}] into ${n + 1} buckets of width ${width.toFixed(3)}.`,
        2,
        new Map(),
        { buckets: n + 1 },
    );
    step += 1;

    const bucketMin = new Array<number>(n + 1).fill(Infinity);
    const bucketMax = new Array<number>(n + 1).fill(-Infinity);

    for (let index = 0; index < n; index += 1) {
        const value = values[index] as number;
        const bucket = width > 0 ? Math.min(n, Math.floor((value - min) / width)) : 0;
        if (value < (bucketMin[bucket] as number)) bucketMin[bucket] = value;
        if (value > (bucketMax[bucket] as number)) bucketMax[bucket] = value;
        yield frame(
            `Placing ${value} in bucket ${bucket}.`,
            3,
            new Map<number, EntityState>([[index, "comparing"]]),
            { bucket },
        );
        step += 1;
    }

    let previousMax: number | null = null;
    for (let bucket = 0; bucket <= n; bucket += 1) {
        const states = new Map<number, EntityState>();
        for (let index = 0; index < n; index += 1) {
            const value = values[index] as number;
            const at = width > 0 ? Math.min(n, Math.floor((value - min) / width)) : 0;
            if (at === bucket) states.set(index, "highlight");
        }
        yield frame(
            `Scanning bucket ${bucket}: ${bucketMin[bucket] === Infinity ? "empty" : `[${bucketMin[bucket]}, ${bucketMax[bucket]}]`}.`,
            4,
            states,
            { bucket },
        );
        step += 1;
        if (bucketMin[bucket] === Infinity) {
            continue;
        }
        if (previousMax !== null) {
            const gap = (bucketMin[bucket] as number) - previousMax;
            if (gap > maxGap) maxGap = gap;
            const markers = new Map<number, EntityState>(states);
            for (let index = 0; index < n; index += 1) {
                const value = values[index] as number;
                if (value === previousMax) markers.set(index, "pivot");
                if (value === bucketMin[bucket]) markers.set(index, "swapped");
            }
            yield frame(
                `Gap from ${previousMax} to ${bucketMin[bucket]} is ${gap}; best so far ${maxGap}.`,
                5,
                markers,
                { bucket, gap },
            );
            step += 1;
        }
        previousMax = bucketMax[bucket] as number;
    }

    yield frame(
        `Done: the maximum gap is ${maxGap}.`,
        6,
        new Map<number, EntityState>(
            values.map((_, index) => [index, "highlight"] as [number, EntityState]),
        ),
        { buckets: n + 1 },
    );
}

const module: AlgorithmModule = {
    id: "maximum-gap",
    name: "Maximum Gap",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the values",
        "find the minimum and maximum value",
        "divide [min, max] into n + 1 equal-width buckets",
        "place each value in its bucket, tracking each bucket's min and max",
        "scan the buckets from left to right",
        "for each nonempty bucket, measure the gap from the previous nonempty bucket",
        "done: report the largest gap",
    ],
    education: {
        intuition:
            "After sorting, the maximum gap sits between two neighbors. Spreading values over n + 1 buckets guarantees an empty bucket, and any gap that crosses an empty bucket is at least one bucket wide. Gaps inside a bucket are narrower than that, so only the boundaries between nonempty buckets matter.",
        invariants: [
            "Each bucket records the smallest and largest value assigned to it.",
            "Bucket indices are nondecreasing with value.",
            "The best gap so far is the largest boundary gap seen.",
        ],
        correctness:
            "With n values in n + 1 buckets at least one bucket is empty. If the true maximum gap were inside a bucket, it would be smaller than the bucket width, but an empty bucket implies a boundary gap of at least one width, a contradiction. Hence the maximum gap is between the maximum of some nonempty bucket and the minimum of the next nonempty bucket, which the scan examines.",
        complexityRationale:
            "Placement and scanning each visit O(n) values and buckets, so the time is O(n) expected. The two bucket arrays hold n + 1 entries, so the space is O(n).",
        uses: [
            "Finding the largest hole in a numeric range",
            "Detecting sparse regions in sampled data",
            "Teaching pigeonhole arguments",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 8 (bucket sort)",
            "Sedgewick and Wayne, Algorithms, Section 2.5 (applications of sorting)",
        ],
        workedExample:
            "For [3, 6, 9, 1] with min 1 and max 9, five buckets have width 1.6. 1 lands in bucket 0, 3 in bucket 1, 6 in bucket 3, and 9 in bucket 4. The nonempty bucket maxima are 1, 3, 6, 9, giving gaps 2, 3, and 3; the maximum is 3.",
    },
};

export default module;
