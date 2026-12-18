/**
 * block-bootstrap.ts - Moving Block Bootstrap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The ordinary bootstrap assumes independent observations, which fails for a
 * time series. The moving block bootstrap resamples whole contiguous blocks
 * instead of single points, so short-range dependence inside each block is
 * preserved. Concatenating enough blocks rebuilds a series of the original
 * length, and the spread of a statistic across many such series estimates its
 * sampling distribution. A seeded generator keeps every run reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B * n) for B resamples of length n
 *   Space: O(B * n) for the recorded indices and statistics
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Bars show the current resampled series or the accumulated statistics.
 *   - The latest bar is highlighted; the final frame reports the interval.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Build labeled bars, highlighting the last entry. */
function makeBars(values: number[], prefix: string): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${prefix}${index + 1}=${value.toFixed(2)}`,
        value,
        state: index === values.length - 1 ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** Moving block bootstrap for a sample mean. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            data?: number[];
            blockLength?: number;
            resamples?: number;
            seed?: number;
            alpha?: number;
        } | null) ?? {};
    const data =
        Array.isArray(task.data) && task.data.length > 0
            ? task.data
                  .slice(0, 500)
                  .map((value) => Number(value))
                  .filter((value) => Number.isFinite(value))
            : [3, 4, 4, 5, 6, 7, 9, 10, 12];
    const n = data.length;
    const blockLength = Math.min(
        n,
        Math.max(1, Math.floor(task.blockLength ?? Math.max(1, Math.round(Math.sqrt(n))))),
    );
    const resamples = Math.min(200, Math.max(2, Math.floor(task.resamples ?? 12)));
    const seed = Math.floor(task.seed ?? 7) || 7;
    const alpha = Number.isFinite(Number(task.alpha))
        ? Math.min(0.5, Math.max(0.01, Number(task.alpha)))
        : 0.1;
    const rng = makeRng(seed);
    const blocksPerResample = Math.ceil(n / blockLength);
    const sampleMean = data.reduce((sum, value) => sum + value, 0) / n;

    const means: number[] = [];
    const starts: number[] = [];
    const indices: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(data, "x"),
        edges: [],
        description: `Moving block bootstrap of ${n} observations with block length ${blockLength} and ${resamples} resamples; sample mean ${sampleMean.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            n,
            blockLength,
            resamples,
            seed,
            alpha,
            sampleMean,
            means: [],
            starts: [],
            indices: [],
        },
    };
    step += 1;

    for (let resample = 0; resample < resamples; resample += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(data, "x"),
            edges: [],
            description: `Resample ${resample + 1} of ${resamples}: begin.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { resample: resample + 1, n, blockLength },
        };
        step += 1;

        const resampleStarts: number[] = [];
        for (let block = 0; block < blocksPerResample; block += 1) {
            const start = Math.min(n - blockLength, Math.floor(rng() * (n - blockLength + 1)));
            resampleStarts.push(start);
            starts.push(start);
        }
        yield {
            stepNumber: step,
            entities: makeBars(resampleStarts, "s"),
            edges: [],
            description: `Drew ${blocksPerResample} block start position(s).`,
            codeLineNumber: 2,
            layout: "array",
            meta: { resample: resample + 1, starts: [...resampleStarts] },
        };
        step += 1;

        const series: number[] = [];
        for (const start of resampleStarts) {
            for (let offset = 0; offset < blockLength && series.length < n; offset += 1) {
                const index = Math.min(n - 1, start + offset);
                indices.push(index);
                series.push(data[index] ?? 0);
            }
        }
        yield {
            stepNumber: step,
            entities: makeBars(series, "y"),
            edges: [],
            description: `Concatenated the blocks into a series of length ${series.length}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { resample: resample + 1, series: [...series] },
        };
        step += 1;

        const mean = series.reduce((sum, value) => sum + value, 0) / Math.max(1, series.length);
        yield {
            stepNumber: step,
            entities: makeBars([mean], "m"),
            edges: [],
            description: `Resample statistic (mean) is ${mean.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { resample: resample + 1, mean },
        };
        step += 1;

        means.push(mean);
        yield {
            stepNumber: step,
            entities: makeBars(means, "m"),
            edges: [],
            description: `Stored ${means.length} statistic(s) so far.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { resample: resample + 1, means: [...means] },
        };
        step += 1;
    }

    const sorted = [...means].sort((a, b) => a - b);
    const lowerIndex = Math.min(sorted.length - 1, Math.floor((alpha / 2) * sorted.length));
    const upperIndex = Math.max(
        0,
        Math.min(sorted.length - 1, Math.ceil((1 - alpha / 2) * sorted.length) - 1),
    );
    const ciLower = sorted[lowerIndex] ?? 0;
    const ciUpper = sorted[upperIndex] ?? 0;

    yield {
        stepNumber: step,
        entities: makeBars(means, "m"),
        edges: [],
        description: `Done: ${(100 * (1 - alpha)).toFixed(0)}% percentile interval for the mean is [${ciLower.toFixed(4)}, ${ciUpper.toFixed(4)}].`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            means: [...means],
            starts: [...starts],
            indices: [...indices],
            ciLower,
            ciUpper,
            alpha,
            n,
            blockLength,
            resamples,
            seed,
        },
    };
}

/** The moving block bootstrap module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If neighboring observations are dependent, resampling single points destroys that structure and the bootstrap underestimates uncertainty. Moving block bootstrap keeps short runs intact: cut the series into overlapping blocks, glue random blocks together, and recompute the statistic. Each synthetic series looks locally like the original, so the spread across resamples reflects the dependence.",
        invariants: [
            "Each resample has exactly n observations.",
            "Every value in a resample comes from a contiguous block of the original series.",
            "Each block start lies between 0 and n - b inclusive.",
        ],
        correctness:
            "Conditional on the observed series, the block resample is stationary within blocks of length b and matches the original short-range dependence up to lag b. As b grows with n but slower than n, the bootstrap distribution of the sample mean converges to the same limit as the true sampling distribution for weakly dependent data, which justifies the percentile interval.",
        complexityRationale:
            "Building one resample copies n values, and computing its mean is another n operations, so B resamples cost O(B * n). Storing the indices and statistics for reproducibility takes O(B * n) space.",
        uses: [
            "Confidence intervals for autocorrelated sensor or financial series",
            "Uncertainty estimates for Markov chain Monte Carlo output",
            "Testing statistics on any ordered sequence without an iid assumption",
        ],
        references: [
            "Kunsch, The Jackknife and the Bootstrap for General Stationary Observations, Annals of Statistics, 1989",
            "Liu, Singh, Moving Blocks Jackknife and Bootstrap Capture Weak Dependence, 1992",
            "Efron, Tibshirani, An Introduction to the Bootstrap, 1993",
        ],
        workedExample:
            "For [3, 4, 4, 5, 6, 7, 9, 10, 12] with block length 3, one block might be [5, 6, 7] and another [10, 12] truncated at the end. Gluing them reproduces the local upward drift, while the means across many resamples spread around the original mean of about 6.7.",
    },
    id: "block-bootstrap",
    name: "Moving Block Bootstrap",
    category: "statistics-probability",
    complexity: { time: "O(B * n)", space: "O(B * n)" },
    defaultInput: {
        data: [3, 4, 4, 5, 6, 7, 9, 10, 12],
        blockLength: 3,
        resamples: 12,
        seed: 7,
        alpha: 0.1,
    },
    visualType: "array",
    run,
    pseudocode: [
        "choose block length b and number of resamples B",
        "for each resample r = 1 to B",
        "draw block starting positions uniformly from 0 to n - b",
        "concatenate the selected blocks to length n",
        "compute and store the statistic on the resampled series",
        "done: report the percentile confidence interval",
    ],
};

export default module;
