/**
 * hdr-histogram.ts - HdrHistogram (log-linear bucketed histogram)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A High Dynamic Range Histogram counts values into log-linear buckets so that
 * every recorded value has a bounded relative error no matter how large it is.
 * The lowest range uses one bucket per integer value; above that, each power of
 * two is split into the same number of sub-buckets. Memory stays proportional
 * to the number of distinct magnitudes rather than to the largest value, which
 * is why latency libraries favor it over exact sorted samples.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per recorded value; O(b log b) to report b quantiles over buckets
 *   Space: O(distinct buckets), bounded by the number of magnitudes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per occupied bucket, labeled by its highest equivalent value.
 *   - The bucket touched by the current value or quantile is highlighted.
 *   - The final frame lists each requested quantile next to its exact value.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Bucket {
    bucket: number;
    sub: number;
    count: number;
    lo: number;
    hi: number;
    rep: number;
}

interface HistogramInput {
    values?: number[];
    digits?: number;
    quantiles?: number[];
}

/** Smallest power of two that is at least the requested resolution. */
function powerOfTwoAtLeast(value: number): number {
    return 2 ** Math.ceil(Math.log2(Math.max(1, value)));
}

/** Split a value into its power-of-two bucket and sub-bucket index. */
function bucketOf(value: number, subBucketCount: number): { bucket: number; sub: number } {
    const v = Math.max(0, Math.floor(value));
    if (v < subBucketCount) return { bucket: 0, sub: v };
    const bucket = Math.floor(Math.log2(v)) - Math.floor(Math.log2(subBucketCount)) + 1;
    return { bucket, sub: Math.floor(v / 2 ** bucket) };
}

/** Lowest, highest, and representative value of one bucket. */
function bucketRange(bucket: number, sub: number): { lo: number; hi: number; rep: number } {
    if (bucket === 0) return { lo: sub, hi: sub, rep: sub };
    const size = 2 ** bucket;
    const lo = sub * size;
    const hi = (sub + 1) * size - 1;
    return { lo, hi, rep: hi };
}

/** Sort buckets by their numeric position. */
function sortedBuckets(map: Map<string, Bucket>): Bucket[] {
    return [...map.values()].sort((a, b) => a.bucket - b.bucket || a.sub - b.sub);
}

/** Build one bar per occupied bucket, highlighting the active bucket. */
function makeBars(buckets: Bucket[], active: string | null): VisualEntity[] {
    return buckets.map((entry) => {
        const key = `${entry.bucket}:${entry.sub}`;
        return {
            id: `bucket-${entry.bucket}-${entry.sub}`,
            type: "bar" as const,
            label: String(entry.rep),
            value: entry.count,
            state: key === active ? "comparing" : "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                bucket: entry.bucket,
                sub: entry.sub,
                count: entry.count,
                lo: entry.lo,
                hi: entry.hi,
                rep: entry.rep,
            },
        };
    });
}

/** Flatten buckets for the frame metadata. */
function bucketMeta(buckets: Bucket[]): number[][] {
    return buckets.map((entry) => [
        entry.bucket,
        entry.sub,
        entry.count,
        entry.lo,
        entry.hi,
        entry.rep,
    ]);
}

/** The HdrHistogram generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HistogramInput | null) ?? {};
    const rawValues =
        Array.isArray(task.values) && task.values.length > 0
            ? task.values.map((value) => Math.max(0, Math.floor(Number(value) || 0)))
            : [1, 5, 5, 10, 100, 500, 1000, 5000, 20000, 100000];
    const digits = Math.max(1, Math.min(5, Math.floor(Number(task.digits) || 3)));
    const quantiles =
        Array.isArray(task.quantiles) && task.quantiles.length > 0
            ? task.quantiles.map((q) => Math.max(0.001, Math.min(1, Number(q) || 0.5)))
            : [0.5, 0.9, 0.99];
    const resolution = 2 * 10 ** digits;
    const subBucketCount = powerOfTwoAtLeast(resolution);
    const buckets = new Map<string, Bucket>();
    const exactSorted = [...rawValues].sort((a, b) => a - b);
    const quantileMeta: number[][] = [];
    let total = 0;
    let minimum = Number.POSITIVE_INFINITY;
    let maximum = 0;
    let sum = 0;
    let step = 0;

    const metaFor = (extra: Record<string, number | string | boolean | number[][]> = {}) => {
        const list = sortedBuckets(buckets);
        return {
            rows: list.length,
            digits,
            subBucketCount,
            total,
            min: total === 0 ? 0 : minimum,
            max: maximum,
            mean: total === 0 ? 0 : sum / total,
            buckets: bucketMeta(list),
            quantiles: quantileMeta.map((row) => [...row]),
            ...extra,
        };
    };

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `HdrHistogram with ${digits} significant digits uses ${subBucketCount} sub-buckets per power of two.`,
        codeLineNumber: 0,
        layout: "array",
        meta: metaFor({ phase: "init" }),
    };
    step += 1;

    for (let index = 0; index < rawValues.length; index += 1) {
        const value = rawValues[index] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(sortedBuckets(buckets), null),
            edges: [],
            description: `Record value ${value} at position ${index}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: metaFor({ phase: "record", value, index }),
        };
        step += 1;

        const { bucket, sub } = bucketOf(value, subBucketCount);
        const range = bucketRange(bucket, sub);
        const key = `${bucket}:${sub}`;
        yield {
            stepNumber: step,
            entities: makeBars(sortedBuckets(buckets), buckets.has(key) ? key : null),
            edges: [],
            description: `${value} falls in bucket ${bucket}, sub-bucket ${sub}, covering ${range.lo} through ${range.hi}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: metaFor({ phase: "locate", value, bucket, sub, lo: range.lo, hi: range.hi }),
        };
        step += 1;

        const existing = buckets.get(key);
        if (existing) {
            existing.count += 1;
        } else {
            buckets.set(key, { bucket, sub, count: 1, ...range });
        }
        total += 1;
        sum += value;
        minimum = Math.min(minimum, value);
        maximum = Math.max(maximum, value);
        yield {
            stepNumber: step,
            entities: makeBars(sortedBuckets(buckets), key),
            edges: [],
            description: `Bucket ${key} now holds ${buckets.get(key)?.count ?? 0} value(s); total count ${total}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: metaFor({ phase: "count", value, bucket, sub }),
        };
        step += 1;
    }

    for (const q of quantiles) {
        const rank = Math.min(total, Math.max(1, Math.ceil(q * total)));
        yield {
            stepNumber: step,
            entities: makeBars(sortedBuckets(buckets), null),
            edges: [],
            description: `Quantile ${q}: the target rank is ${rank} of ${total}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: metaFor({ phase: "quantile", q, rank }),
        };
        step += 1;

        let cumulative = 0;
        let selected: Bucket | null = null;
        for (const entry of sortedBuckets(buckets)) {
            cumulative += entry.count;
            if (cumulative >= rank) {
                selected = entry;
                break;
            }
        }
        const estimate = selected ? selected.rep : maximum;
        const exact = exactSorted[Math.min(exactSorted.length - 1, rank - 1)] ?? 0;
        const selectedKey = selected ? `${selected.bucket}:${selected.sub}` : null;
        yield {
            stepNumber: step,
            entities: makeBars(sortedBuckets(buckets), selectedKey),
            edges: [],
            description: `Walking buckets in order reaches rank ${rank} at value ${estimate}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: metaFor({ phase: "walk", q, rank, cumulative, estimate }),
        };
        step += 1;

        quantileMeta.push([q, estimate, exact]);
        yield {
            stepNumber: step,
            entities: makeBars(sortedBuckets(buckets), selectedKey),
            edges: [],
            description: `Quantile ${q} reports ${estimate}; the exact nearest-rank value is ${exact}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: metaFor({ phase: "report", q, estimate, exact }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(sortedBuckets(buckets), null),
        edges: [],
        description: `${total} value(s) spread over ${buckets.size} bucket(s); every reported quantile is within the relative error bound.`,
        codeLineNumber: 7,
        layout: "array",
        meta: metaFor({ phase: "done" }),
    };
}

/** The HdrHistogram module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Exact samples cost memory proportional to how many you keep. Instead, round each value into a bucket whose width grows with magnitude: fine buckets for small numbers, wider buckets for large ones. Counts per bucket answer quantiles cheaply, and because bucket widths grow in step with values, the relative error stays roughly constant everywhere.",
        invariants: [
            "Every bucket's range is disjoint from every other bucket's range.",
            "A value is always recorded in a bucket whose range contains it.",
            "Relative error of any reported value is below two over the sub-bucket count.",
        ],
        correctness:
            "For a value v below the sub-bucket count the bucket is exact. Above it, the bucket index is derived from the binary magnitude of v, and the sub-bucket is v divided by that power of two. All values sharing a bucket share that magnitude and differ only in the sub-bucket index, so the bucket range is contiguous and contains v. Walking buckets in ascending order and stopping when the cumulative count reaches the target rank returns the bucket that contains the exact nearest-rank sample, and its representative differs from that sample by less than one sub-bucket width in relative terms.",
        complexityRationale:
            "Locating a bucket takes constant arithmetic on the bit length of the value, so recording is O(1). Reporting a quantile walks the occupied buckets once, and the number of occupied buckets is bounded by the number of distinct binary magnitudes, which grows only with the logarithm of the largest value.",
        uses: [
            "Latency percentile tracking in services and databases",
            "Response-time measurement in load tests",
            "Approximate distribution summaries with a guaranteed error bound",
        ],
        references: [
            "HdrHistogram project documentation, HdrHistogram GitHub repository",
            "Cormode and Hadjieleftheriou, Finding the Frequent Items in Streams of Data, 2009",
        ],
        workedExample:
            "With three significant digits there are 2048 sub-buckets. The value 5000 has binary magnitude 12, so it lands in bucket 2 with sub-bucket 1250, covering 5000 through 5003. Reporting the 90th percentile walks counts upward and returns the highest value of the first bucket whose running total reaches the target rank, within about one part in a thousand of the true sample.",
    },
    id: "hdr-histogram",
    name: "HdrHistogram",
    category: "production-systems",
    complexity: { time: "O(1) per value", space: "O(distinct buckets)" },
    defaultInput: {
        values: [1, 5, 5, 10, 100, 500, 1000, 5000, 20000, 100000],
        digits: 3,
        quantiles: [0.5, 0.9, 0.99],
    },
    visualType: "array",
    run,
    pseudocode: [
        "choose the resolution from the significant digits and size the sub-buckets",
        "for each recorded value",
        "split the value into a power-of-two bucket and a sub-bucket index",
        "increment that bucket count and update total, minimum, maximum, and sum",
        "for each requested quantile",
        "walk buckets in ascending order accumulating counts",
        "report the representative value of the bucket that reaches the target rank",
        "done: report the quantiles and their exact nearest-rank counterparts",
    ],
};

export default module;
