/**
 * histogram-based-outlier-score.ts - HBOS Anomaly Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HBOS scores each point by how surprised a per-feature histogram is to see
 * it. Each feature is cut into equal-width bins and the bin density is just
 * its share of points divided by the bin width. A point landing in a sparse
 * bin gets a large negative log density for that feature; summing over
 * features gives one anomaly score. Independent histograms make the method
 * linear and embarrassingly parallel.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d) for n points and d features
 *   Space: O(d * bins) for the histograms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the bin counts and then the densities of one feature.
 *   - Point bars accumulate the score feature by feature.
 *   - The final frame ranks points from most to least anomalous.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const EPSILON = 1e-12;

function columns(data: number[][]): number[][] {
    const width = data.reduce((max, row) => Math.max(max, row.length), 0);
    const result: number[][] = [];
    for (let f = 0; f < width; f += 1) {
        result.push(data.map((row) => row[f] ?? 0));
    }
    return result;
}

function makeBars(values: number[], active: number, prefix: string): VisualEntity[] {
    return values.map((value, index) => ({
        id: `${prefix}-${index}`,
        type: "bar" as const,
        label: `${prefix}${index}=${value.toFixed(4)}`,
        value,
        state: (index === active ? "highlight" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The HBOS generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { data?: number[][]; bins?: number } | null) ?? {};
    const data: number[][] = Array.isArray(task.data) && task.data.length > 0
        ? task.data.filter((row): row is number[] => Array.isArray(row) && row.every((v) => typeof v === "number" && Number.isFinite(v)))
        : [
              [10, 10, 10],
              [11, 10.5, 9.5],
              [9.5, 11, 10],
              [10.5, 9.5, 10.5],
              [9, 10, 11],
              [10, 11, 9],
              [10.2, 9.8, 10.1],
              [100, -40, 75],
          ];
    const bins = Math.max(2, Math.min(20, typeof task.bins === "number" ? Math.floor(task.bins) : 5));
    const features = columns(data);
    const n = data.length;

    const ranges: Array<{ min: number; max: number; width: number }> = features.map((values) => {
        const min = values.reduce((a, b) => Math.min(a, b), Infinity);
        const max = values.reduce((a, b) => Math.max(a, b), -Infinity);
        const width = max > min ? (max - min) / bins : 1;
        return { min, max, width };
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Prepared ${n} points with ${features.length} features and ${bins} bins per histogram.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            phase: "ranges",
            bins,
            ranges: ranges.map((r) => ({ min: Number(r.min.toFixed(4)), max: Number(r.max.toFixed(4)), width: Number(r.width.toFixed(4)) })),
        },
    };
    step += 1;

    const countsPerFeature: number[][] = [];
    for (let f = 0; f < features.length; f += 1) {
        const range = ranges[f];
        if (!range) {
            continue;
        }
        const counts = new Array<number>(bins).fill(0);
        for (const value of features[f] ?? []) {
            const raw = Math.floor((value - range.min) / range.width);
            const index = Math.max(0, Math.min(bins - 1, Number.isFinite(raw) ? raw : 0));
            counts[index] = (counts[index] ?? 0) + 1;
        }
        countsPerFeature.push(counts);
        yield {
            stepNumber: step,
            entities: makeBars(counts, -1, "bin"),
            edges: [],
            description: `Feature ${f}: counted points per bin (${counts.join(", ")}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: { phase: "counts", feature: f, counts: [...counts] },
        };
        step += 1;

        const densities = counts.map((count) => count / (n * range.width));
        yield {
            stepNumber: step,
            entities: makeBars(densities, -1, "bin"),
            edges: [],
            description: `Feature ${f}: normalized counts to densities with width ${range.width.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { phase: "densities", feature: f, densities: densities.map((value) => Number(value.toFixed(8))) },
        };
        step += 1;
    }

    const scores = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
        for (let f = 0; f < features.length; f += 1) {
            const range = ranges[f];
            const counts = countsPerFeature[f];
            if (!range || !counts) {
                continue;
            }
            const value = features[f]?.[i] ?? 0;
            const raw = Math.floor((value - range.min) / range.width);
            const index = Math.max(0, Math.min(bins - 1, Number.isFinite(raw) ? raw : 0));
            const density = (counts[index] ?? 0) / (n * range.width);
            scores[i] = (scores[i] ?? 0) - Math.log(Math.max(density, EPSILON));
        }
        yield {
            stepNumber: step,
            entities: makeBars(scores, i, "point"),
            edges: [],
            description: `Point ${i}: accumulated score ${(scores[i] ?? 0).toFixed(4)} across all features.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { phase: "score", pointIndex: i, runningScores: scores.map((value) => Number(value.toFixed(6))) },
        };
        step += 1;
    }

    const ranking = scores.map((_value, index) => index).sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0) || a - b);
    yield {
        stepNumber: step,
        entities: makeBars(ranking.map((index) => scores[index] ?? 0), -1, "rank"),
        edges: [],
        description: `Ranked points from most to least anomalous: ${ranking.join(", ")}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { phase: "ranking", ranking: [...ranking] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(ranking.map((index) => scores[index] ?? 0), -1, "rank"),
        edges: [],
        description: `Finished: point ${ranking[0]} has the highest outlier score ${(scores[ranking[0] ?? 0] ?? 0).toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            phase: "done",
            bins,
            scores: scores.map((value) => Number(value.toFixed(6))),
            ranking: [...ranking],
        },
    };
}

/** The HBOS module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine describing each column of a table with a simple bar chart. A value in a tall bar is ordinary; a value in a nearly empty bar is strange. HBOS adds up that strangeness across columns. Because each column is handled alone, it never notices that a point is odd in a combination of features, but it is fast, needs one pass, and handles wide tables easily.",
        invariants: [
            "Every point contributes one count to exactly one bin per feature.",
            "Bin densities integrate to one over the observed range of each feature.",
            "Scores are sums of nonnegative terms, so adding a feature can only raise a score.",
        ],
        correctness:
            "The negative log density of a point is the self-information of the bin it falls into under that feature's empirical distribution. Summing self-informations treats features as independent and yields the negative log likelihood of the point under a product of histograms. Ranking by that quantity ranks by likelihood, so the highest-scoring points are exactly those the independent-histogram model finds least probable. The assumption of independence is the method's main limitation, not an implementation error.",
        complexityRationale:
            "Building each histogram scans its feature once, and scoring scans all features for every point, so the total is O(n * d). Memory holds d histograms of a fixed number of bins, which is O(d * bins) and independent of n.",
        uses: [
            "Fast first-pass anomaly screening on tabular data",
            "Monitoring many numeric metrics where a joint model is too expensive",
            "A baseline to compare against isolation forests or local outlier factors",
        ],
        references: [
            "M. Goldstein and A. Dengel, Histogram-based Outlier Score (HBOS), KI 2012",
            "C. C. Aggarwal, Outlier Analysis, 2017",
        ],
        workedExample:
            "Take eight points on one feature mostly between 9 and 11 with one value at 100, using five bins from 9 to 100. The first four bins have width 18.2 and hold two points each, so their density is 2/(8 * 18.2) = 0.0137. The last bin holds only the value 100 with density 1/(8 * 18.2) = 0.0069. The outlier's negative log density is larger by about ln 2, before other features add even more evidence.",
    },
    id: "histogram-based-outlier-score",
    name: "Histogram-Based Outlier Score",
    category: "ml-ai",
    complexity: { time: "O(n * d)", space: "O(d * bins)" },
    defaultInput: {
        data: [
            [10, 10, 10],
            [11, 10.5, 9.5],
            [9.5, 11, 10],
            [10.5, 9.5, 10.5],
            [9, 10, 11],
            [10, 11, 9],
            [10.2, 9.8, 10.1],
            [100, -40, 75],
        ],
        bins: 5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "compute the minimum, maximum, and bin width for each feature",
        "count how many points fall in each bin",
        "normalize each bin count to a density count / (n * width)",
        "for each point sum minus log density over its features",
        "rank the points from most to least anomalous",
        "done: report the outlier scores",
    ],
};

export default module;
