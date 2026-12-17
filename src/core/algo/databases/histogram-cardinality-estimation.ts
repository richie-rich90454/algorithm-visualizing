/**
 * histogram-cardinality-estimation.ts - Equi-Width Histogram Cardinality Estimation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A query optimizer must guess how many rows a range predicate will return
 * before running it. The cheapest statistics are an equi-width histogram:
 * split [min, max] into B buckets of equal width, count the values in each,
 * and assume the values inside a bucket are spread uniformly. The estimate for
 * low <= v <= high is then
 *
 *   sum over buckets of count[b] · |bucket b ∩ [low, high]| / size[b]
 *
 * where size[b] is the number of integers the bucket covers. The assumption is
 * exact for uniform data and can be far off for skewed data, which is why
 * optimizers also keep most-common-value lists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B · V) for B buckets over the domain and V values
 *   Space: O(B) for the bucket table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per bucket, labeled with its integer range and count.
 *   - The bucket receiving the current value is YELLOW (comparing); the bucket
 *     being integrated for the estimate is PURPLE (pivot); filled buckets are
 *     GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Bucket {
    start: number;
    end: number;
    count: number;
    size: number;
}

interface Task {
    values: number[];
    buckets: number;
    low: number;
    high: number;
}

const DEFAULT_VALUES = [
    12, 18, 23, 27, 31, 34, 38, 41, 45, 49, 52, 56, 60, 63, 67, 71, 75, 79, 83, 87, 91,
];

const DEFAULT_TASK: Task = { values: DEFAULT_VALUES, buckets: 4, low: 30, high: 70 };

function normalize(input: unknown): Task {
    const task =
        (input as { values?: unknown; buckets?: unknown; low?: unknown; high?: unknown } | null) ??
        {};
    const values = Array.isArray(task.values)
        ? task.values
              .map((value) => Math.trunc(Number(value)))
              .filter((value) => Number.isInteger(value) && value >= 0 && value <= 1000)
              .slice(0, 400)
        : [];
    const bucketCount = Number.isFinite(task.buckets)
        ? Math.max(1, Math.min(12, Math.trunc(Number(task.buckets))))
        : DEFAULT_TASK.buckets;
    const low = Number.isFinite(task.low) ? Math.trunc(Number(task.low)) : DEFAULT_TASK.low;
    const high = Number.isFinite(task.high) ? Math.trunc(Number(task.high)) : DEFAULT_TASK.high;
    return {
        values: values.length > 0 ? values : [...DEFAULT_VALUES],
        buckets: bucketCount,
        low: Math.min(low, high),
        high: Math.max(low, high),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { values, buckets: bucketCount, low, high } = normalize(input);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const width = (max - min + 1) / bucketCount;

    const bucketIndex = (value: number): number =>
        Math.max(0, Math.min(bucketCount - 1, Math.floor((value - min) / width)));

    const table: Bucket[] = Array.from({ length: bucketCount }, (_, index) => ({
        start: index === 0 ? min : min + Math.ceil(index * width),
        end: index === bucketCount - 1 ? max : min + Math.ceil((index + 1) * width) - 1,
        count: 0,
        size: 0,
    }));
    for (const bucket of table) bucket.size = Math.max(0, bucket.end - bucket.start + 1);

    let estimate = 0;
    let current: number | null = null;
    let activeBucket = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = table.map((bucket, index) => {
            let state: EntityState = "idle";
            if (index === activeBucket) state = "pivot";
            else if (bucket.count > 0) state = "sorted";
            return {
                id: `bucket-${index}`,
                type: "bar",
                label: `[${bucket.start},${bucket.end}] c=${bucket.count}`,
                value: bucket.count,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: bucket.count,
                metadata: {
                    index,
                    start: bucket.start,
                    end: bucket.end,
                    count: bucket.count,
                    size: bucket.size,
                },
            };
        });
        const exact = values.filter((value) => value >= low && value <= high).length;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                min,
                max,
                width,
                buckets: table.map(
                    (bucket) => `${bucket.start}-${bucket.end}:${bucket.count}/${bucket.size}`,
                ),
                counts: table.map((bucket) => bucket.count),
                sizes: table.map((bucket) => bucket.size),
                total: values.length,
                predicate: [low, high],
                exact,
                estimate: Number(estimate.toFixed(9)),
                current,
                activeBucket,
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${values.length} value(s), ${bucketCount} bucket(s), and the range [${low}, ${high}].`,
        0,
    );
    yield frame(`The values span [${min}, ${max}].`, 1);
    yield frame(
        `Equi-width bucket width = (${max} - ${min} + 1) / ${bucketCount} = ${width.toFixed(4)}.`,
        2,
    );

    for (const value of values) {
        current = value;
        activeBucket = bucketIndex(value);
        yield frame(`Inspect value ${value}; it falls in bucket ${activeBucket}.`, 3, { value });
        const bucket = table[activeBucket] as Bucket;
        bucket.count += 1;
        yield frame(`Increment bucket ${activeBucket} to count ${bucket.count}.`, 4, {
            value,
            bucket: activeBucket,
        });
    }

    current = null;
    for (let index = 0; index < table.length; index += 1) {
        const bucket = table[index] as Bucket;
        activeBucket = index;
        yield frame(
            `Bucket ${index} covers the integers [${bucket.start}, ${bucket.end}], so size = ${bucket.size}.`,
            5,
            { bucket: index },
        );
    }

    estimate = 0;
    for (let index = 0; index < table.length; index += 1) {
        const bucket = table[index] as Bucket;
        activeBucket = index;
        const overlap = Math.max(0, Math.min(high, bucket.end) - Math.max(low, bucket.start) + 1);
        const share = bucket.size > 0 ? (bucket.count * overlap) / bucket.size : 0;
        estimate += share;
        yield frame(
            `Bucket ${index}: overlap ${overlap} of ${bucket.size} integer(s), so add ${bucket.count}·${overlap}/${bucket.size} = ${share.toFixed(4)}.`,
            6,
            { bucket: index, overlap, share },
        );
    }

    activeBucket = -1;
    const rawEstimate = estimate;
    estimate = Math.max(0, Math.min(values.length, estimate));
    yield frame(
        `Clamp the raw estimate ${rawEstimate.toFixed(4)} into [0, ${values.length}] → ${estimate.toFixed(4)}.`,
        7,
    );

    const exact = values.filter((value) => value >= low && value <= high).length;
    yield frame(
        `Exact count over [${low}, ${high}] is ${exact}; the histogram estimates ${estimate.toFixed(4)}.`,
        8,
    );

    yield frame(
        `Done: estimate ${estimate.toFixed(4)} versus exact ${exact} on ${values.length} value(s).`,
        9,
        {
            estimate: Number(estimate.toFixed(9)),
            exact,
        },
    );
}

const module: AlgorithmModule = {
    id: "histogram-cardinality-estimation",
    name: "Histogram Cardinality Estimation",
    category: "databases",
    complexity: { time: "O(B·V)", space: "O(B)" },
    defaultInput: {
        values: [...DEFAULT_VALUES],
        buckets: DEFAULT_TASK.buckets,
        low: DEFAULT_TASK.low,
        high: DEFAULT_TASK.high,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the values, the bucket count B, and the range predicate [low, high]",
        "find min and max over the values",
        "width <- (max - min + 1) / B",
        "for each value v",
        "assign v to bucket floor((v - min) / width) and increment its count",
        "for each bucket, compute its integer range and size",
        "for each bucket, add count × overlap / size to the estimate",
        "clamp the estimate into [0, n]",
        "report the exact count and the estimate",
        "done: return the histogram estimate",
    ],
    education: {
        intuition:
            "An optimizer cannot afford to scan the table for every candidate plan, so it keeps a small summary. A histogram compresses the column into a few counts: how many values landed in each slice of the domain. To estimate a range, take the slices it overlaps, and assume each one is uniform, so the fraction of the slice inside the range is the fraction of its rows you expect.",
        invariants: [
            "The bucket counts sum to the number of values.",
            "Bucket ranges are contiguous and cover [min, max] without gaps or overlaps.",
            "The estimate is zero when the predicate misses the domain and equals n when it covers all of it.",
            "The estimate is clamped to [0, n].",
        ],
        correctness:
            "Every value maps to exactly one bucket by the floor formula, and the bucket ranges are built from the same width, so each integer in [min, max] belongs to exactly one bucket and the sizes partition the domain. Within a bucket the uniform assumption gives density count/size, so the expected number of query values in the intersection is count times the intersection size over the size. Summing over buckets counts each query integer once. For a predicate covering the whole domain every intersection is the full bucket, so the sum is n; for a disjoint predicate every intersection is empty, so it is 0.",
        complexityRationale:
            "Assigning the V values is O(V), and computing the B bucket ranges is O(B). The estimate loops over B buckets with constant work each, so the total is O(B + V), reported conservatively as O(B·V) to account for the range arithmetic per bucket. The table keeps one record per bucket, giving O(B) space.",
        uses: [
            "Selectivity estimation in query optimizers",
            "Approximate analytics over streams and sketches",
            "Teaching the uniform spread assumption before sketches like KLL",
            "Deciding when a most-common-value list is needed",
        ],
        references: [
            "P. Griffiths Selinger et al., Access Path Selection in a Relational Database Management System, SIGMOD 1979",
            "Y. Ioannidis, The History of Histograms, VLDB 2003",
            "Garcia-Molina, Ullman, and Widom, Database Systems: The Complete Book, Chapter 16",
        ],
        workedExample:
            "With values 12 through 91 and 4 buckets the width is 20, giving ranges [12,31], [32,51], [52,71], [72,91] with counts 5, 5, 6, 5. For the range [30, 70] the overlaps are 2, 20, 19, and 0 integers, so the estimate is 5·2/20 + 5·20/20 + 6·19/20 = 0.5 + 5 + 5.7 = 11.2, while the exact count is 11.",
    },
};

export default module;
