/**
 * learned-sort.ts - Learned Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Learned sort fits a cheap rank model to a sample of the input, then uses the
 * model to scatter every value into an ordered bucket. The model is a least
 * squares line from value to rank; a positive slope makes the predicted bucket
 * a non-decreasing function of the value, which is exactly what keeps buckets
 * in order even when the prediction is inaccurate. Each bucket is finished
 * with insertion sort and the buckets are concatenated.
 *
 * The model only decides where a value goes, never the final order inside a
 * bucket, so an imperfect fit costs balance but not correctness. When the fit
 * is flat or decreasing (ties, a tiny sample, or a constant array), the module
 * falls back to a range-based line that is still monotone.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) typical, O(n^2) worst case from the bucket sorts
 *   Space: O(n) for the buckets and output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the buckets in order followed by the unread input.
 *   - The value being predicted or scattered is YELLOW (active).
 *   - The bucket being sorted is PINK (highlight).
 *   - The output prefix is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The bucket index is monotone in the value, so concatenation is safe.
 *   - Bucket count and sample count are both about the square root of n.
 *   - The fit is deterministic; no random sampling is used.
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 1, 4, 2, 5, 3];
    const n = arr.length;
    let step = 0;
    let comparisons = 0;
    let moves = 0;

    const frame = (
        display: number[],
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(display, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves, ...extra },
    });

    yield frame(arr, 0, "Learned sort: first check whether the input is already trivial.");
    step += 1;

    if (n <= 1) {
        const done = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
        yield frame(arr, 7, "Zero or one value is already sorted.", done, { buckets: 1, slope: 0 });
        return;
    }

    const sampleCount = Math.min(n, Math.max(2, Math.ceil(Math.sqrt(n))));
    const sampleIndices: number[] = [];
    for (let s = 0; s < sampleCount; s += 1) {
        sampleIndices.push(Math.min(n - 1, Math.floor(((s + 0.5) * n) / sampleCount)));
    }
    const sampleValues = sampleIndices.map((index) => arr[index] as number).sort((a, b) => a - b);

    const sampleStates = new Map<number, EntityState>(
        sampleIndices.map((index) => [index, "highlight"]),
    );
    yield frame(
        arr,
        1,
        `Sample ${sampleCount} evenly spaced values to train the rank model.`,
        sampleStates,
        { buckets: 0, slope: 0 },
    );
    step += 1;

    const meanX = sampleValues.reduce((sum, value) => sum + value, 0) / sampleCount;
    const ranks = sampleValues.map((_, rank) =>
        sampleCount === 1 ? 0 : (rank * (n - 1)) / (sampleCount - 1),
    );
    const meanY = ranks.reduce((sum, value) => sum + value, 0) / sampleCount;
    let cov = 0;
    let variance = 0;
    for (let s = 0; s < sampleCount; s += 1) {
        const dx = (sampleValues[s] as number) - meanX;
        cov += dx * ((ranks[s] as number) - meanY);
        variance += dx * dx;
    }
    let slope = variance > 0 ? cov / variance : 0;
    let intercept = meanY - slope * meanX;

    const min = Math.min(...arr);
    const max = Math.max(...arr);
    if (!Number.isFinite(slope) || slope <= 0) {
        if (max > min) {
            slope = (n - 1) / (max - min);
            intercept = -slope * min;
        } else {
            slope = 0;
            intercept = 0;
        }
    }

    yield frame(
        arr,
        2,
        `Fit rank ≈ ${slope.toFixed(3)} · value ${intercept >= 0 ? "+" : "-"} ${Math.abs(intercept).toFixed(3)}.`,
        sampleStates,
        { buckets: 0, slope: Number(slope.toFixed(4)) },
    );
    step += 1;

    const bucketCount = Math.max(1, Math.floor(Math.sqrt(n)));
    const bucketOf = (value: number): number => {
        const predicted = slope * value + intercept;
        const scaled = Math.floor((predicted / Math.max(n, 1)) * bucketCount);
        return Math.max(0, Math.min(bucketCount - 1, scaled));
    };

    const buckets: number[][] = Array.from({ length: bucketCount }, () => []);
    for (let i = 0; i < n; i += 1) {
        const value = arr[i] as number;
        const bucket = bucketOf(value);
        const remainingStart = buckets.reduce((sum, list) => sum + list.length, 0);
        const predictionStates = new Map<number, EntityState>([[remainingStart, "comparing"]]);
        yield frame(
            [...buckets.flat(), ...arr.slice(i)],
            3,
            `Predict bucket ${bucket} for ${value}.`,
            predictionStates,
            { buckets: bucketCount, slope: Number(slope.toFixed(4)) },
        );
        step += 1;

        buckets[bucket]!.push(value);
        moves += 1;
        const offset = buckets.slice(0, bucket).reduce((sum, list) => sum + list.length, 0);
        const placed = new Map<number, EntityState>([
            [offset + buckets[bucket]!.length - 1, "active"],
        ]);
        yield frame(
            [...buckets.flat(), ...arr.slice(i + 1)],
            4,
            `Scatter ${value} into bucket ${bucket}.`,
            placed,
            { buckets: bucketCount, slope: Number(slope.toFixed(4)) },
        );
        step += 1;
    }

    for (let b = 0; b < bucketCount; b += 1) {
        const bucket = buckets[b] as number[];
        const start = buckets.slice(0, b).reduce((sum, list) => sum + list.length, 0);
        for (let j = 1; j < bucket.length; j += 1) {
            const key = bucket[j] as number;
            let t = j - 1;
            while (t >= 0 && (bucket[t] as number) > key) {
                bucket[t + 1] = bucket[t] as number;
                t -= 1;
                comparisons += 1;
                moves += 1;
            }
            if (t >= 0) {
                comparisons += 1;
            }
            bucket[t + 1] = key;
            if (t + 1 !== j) {
                moves += 1;
            }
            yield frame(
                buckets.flat(),
                5,
                `Insertion sort places ${key} inside bucket ${b}.`,
                new Map([[start + t + 1, "swapped"]]),
                { buckets: bucketCount, slope: Number(slope.toFixed(4)) },
            );
            step += 1;
        }
    }

    yield frame(buckets.flat(), 5, "Every bucket is now sorted with insertion sort.", new Map(), {
        buckets: bucketCount,
        slope: Number(slope.toFixed(4)),
    });
    step += 1;

    const result: number[] = [];
    for (let b = 0; b < bucketCount; b += 1) {
        result.push(...(buckets[b] as number[]));
        const rest = buckets.slice(b + 1).flat();
        const sorted = new Map<number, EntityState>(result.map((_, index) => [index, "sorted"]));
        yield frame(
            [...result, ...rest],
            6,
            `Append bucket ${b}; the output prefix has ${result.length} value(s).`,
            sorted,
            { buckets: bucketCount, slope: Number(slope.toFixed(4)) },
        );
        step += 1;
    }

    const done = new Map<number, EntityState>(result.map((_, index) => [index, "sorted"]));
    yield frame(result, 7, `Done: ${n} values sorted with ${comparisons} comparison(s).`, done, {
        buckets: bucketCount,
        slope: Number(slope.toFixed(4)),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a model can guess where a value belongs, the guess can be used as a bucket index instead of a fixed range split. Fit a line from value to rank on a small sample, scatter every value by its predicted position, then finish each bucket with insertion sort. The model does not need to be accurate; it only needs to be monotone, because monotone predictions keep buckets in value order.",
        invariants: [
            "The predicted bucket index never decreases as the value increases.",
            "Every input value appears in exactly one bucket at every moment after it is scattered.",
            "Each bucket is in non-decreasing order before concatenation.",
        ],
        correctness:
            "For values x ≤ y, a non-negative slope gives predicted(x) ≤ predicted(y), and flooring plus clamping preserves that order, so bucket(x) ≤ bucket(y). Therefore every value in bucket b is at most every value in bucket b+1. Sorting each bucket and concatenating them in index order produces a globally sorted array. A flat or negative fit is replaced by a positive range line, or by a constant line when all values are equal, so the monotonicity argument always applies.",
        complexityRationale:
            "Sampling and sorting the sample costs O(s log s) with s about sqrt(n). Scattering is O(n) plus O(n) bucket bookkeeping. Insertion sort costs O(m^2) for a bucket of size m, which is O(n) per bucket when data is uniform and O(n^2) in the worst case when one bucket takes everything. Concatenation is O(n). The buckets hold all n values, so space is O(n).",
        uses: [
            "Learned index structures that replace search-tree navigation with models",
            "Adaptive sorting of numeric columns in analytical databases",
            "Teaching how a model can guide a distribution sort without deciding the final order",
        ],
        references: [
            "Kraska et al., The Case for Learned Index Structures, SIGMOD 2018",
            "Ferragina and Vinciguerra, Learned Data Structures, 2020",
        ],
        workedExample:
            "For [5, 1, 4, 2, 5, 3] a sample such as [1, 2, 4, 5] fits a rising line. Values near 1 land in the first bucket, values near 5 in the last, and each bucket is insertion sorted. Even if the line misplaces 4 next to 5, both land in the same or adjacent buckets, and concatenation still yields [1, 2, 3, 4, 5, 5].",
    },
    id: "learned-sort",
    name: "Learned Sort",
    category: "sorting",
    complexity: { time: "O(n log n) typical, O(n²) worst", space: "O(n)" },
    defaultInput: [5, 1, 4, 2, 5, 3],
    visualType: "array",
    run,
    pseudocode: [
        "if the array has at most one element, it is already sorted",
        "take an evenly spaced sample of values",
        "fit rank ≈ slope · value + intercept by least squares",
        "choose b buckets and predict each value's bucket",
        "scatter every value into its predicted bucket",
        "sort each bucket with insertion sort",
        "concatenate the buckets in index order",
        "done: the array is sorted",
    ],
};

export default module;
