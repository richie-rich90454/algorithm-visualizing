/**
 * hampel-filter.ts - Hampel outlier filter.
 *
 * For every sample the Hampel filter looks at a sliding window, takes its
 * median m, and measures the spread with the median absolute deviation
 *   MAD = median(|v - m|).
 * A sample is called an outlier when |x - m| > sigma * 1.4826 * MAD, where the
 * factor 1.4826 makes MAD a consistent estimate of the standard deviation for
 * Gaussian data. Outliers are replaced by the window median, which makes the
 * filter robust to a few extreme values without smoothing ordinary samples.
 *
 *   Time:  O(n * w log w) for window size w
 *   Space: O(n) for the filtered copy
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function format(value: number): string {
    if (!Number.isFinite(value)) return String(value);
    if (value === 0) return "0";
    const magnitude = Math.abs(value);
    if (magnitude >= 1e5 || magnitude < 1e-2) return value.toExponential(2);
    return value.toFixed(3);
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function makeBars(
    values: number[],
    current: number,
    outliers: Set<number>,
    window: { lo: number; hi: number } | null,
): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (index === current) state = "comparing";
        else if (outliers.has(index)) state = "error";
        else if (window && index >= window.lo && index <= window.hi) state = "highlight";
        else if (index < current) state = "sorted";
        return {
            id: `value-${index}`,
            type: "bar" as const,
            label: format(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; window?: number; sigma?: number } | null) ?? {};
    const source = Array.isArray(task.values)
        ? task.values
              .filter((value) => typeof value === "number" && Number.isFinite(value))
              .slice(0, 200)
        : [];
    const values =
        source.length >= 3 ? source : [1, 1.1, 0.9, 1.05, 12, 0.95, 1.02, 0.98, 1.0, 1.03];
    const requested = typeof task.window === "number" ? Math.trunc(task.window) : 5;
    const window = Math.min(99, Math.max(3, requested % 2 === 0 ? requested + 1 : requested));
    const sigma = typeof task.sigma === "number" && task.sigma >= 0 ? task.sigma : 3;
    const radius = Math.floor(window / 2);
    const n = values.length;

    const filtered = [...values];
    const outliers: number[] = [];
    const medians: number[] = [];
    const thresholds: number[] = [];
    let step = 0;

    const frame = (
        index: number,
        windowRange: { lo: number; hi: number } | null,
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(filtered, index, new Set(outliers), windowRange),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            index,
            window,
            sigma,
            filtered,
            outliers,
            medians,
            thresholds,
            ...extra,
        },
    });

    yield {
        stepNumber: step++,
        entities: makeBars(values, -1, new Set(), null),
        edges: [],
        description: `Filter ${n} samples with a window of ${window} and a threshold of ${sigma} scaled MADs.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { window, sigma, filtered, outliers, medians, thresholds },
    };

    for (let i = 0; i < n; i += 1) {
        const lo = Math.max(0, i - radius);
        const hi = Math.min(n - 1, i + radius);
        const local = values.slice(lo, hi + 1);
        yield frame(
            i,
            { lo, hi },
            `Window for sample ${i}: indices ${lo} through ${hi} (${local.length} values).`,
            1,
        );

        const m = median(local);
        medians[i] = m;
        yield frame(i, { lo, hi }, `Median of the window is ${format(m)}.`, 2, { median: m });

        const mad = median(local.map((value) => Math.abs(value - m)));
        const threshold = sigma * 1.4826 * mad;
        thresholds[i] = threshold;
        yield frame(
            i,
            { lo, hi },
            `MAD is ${format(mad)}, so the outlier threshold is ${format(threshold)}.`,
            2,
            {
                median: m,
                mad,
                threshold,
            },
        );

        const deviation = Math.abs(values[i] - m);
        const replaced = deviation > threshold;
        if (replaced) {
            filtered[i] = m;
            outliers.push(i);
        }
        yield frame(
            i,
            { lo, hi },
            replaced
                ? `Sample ${i} deviates by ${format(deviation)} > ${format(threshold)}: replace it with ${format(m)}.`
                : `Sample ${i} deviates by ${format(deviation)} <= ${format(threshold)}: keep it.`,
            3,
            { median: m, mad, threshold, deviation, replaced },
        );

        yield frame(
            i,
            null,
            `Record filtered value ${format(filtered[i])} and advance to sample ${i + 1}.`,
            4,
            {
                median: m,
                threshold,
                replaced,
            },
        );
    }

    yield {
        stepNumber: step,
        entities: makeBars(filtered, -1, new Set(outliers), null),
        edges: [],
        description: `Done: ${outliers.length} outlier${outliers.length === 1 ? "" : "s"} replaced${outliers.length ? ` at indices ${outliers.join(", ")}` : ""}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { window, sigma, filtered, outliers, medians, thresholds },
    };
}

const module: AlgorithmModule = {
    id: "hampel-filter",
    name: "Hampel Filter",
    category: "math",
    complexity: { time: "O(n w log w)", space: "O(n)" },
    defaultInput: {
        values: [1, 1.1, 0.9, 1.05, 12, 0.95, 1.02, 0.98, 1.0, 1.03],
        window: 5,
        sigma: 3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read values, window radius h, and threshold multiplier sigma",
        "for each index i, take the window values[max(0,i-h) .. min(n-1,i+h)]",
        "compute m = median(window) and mad = median(|v - m|), then threshold = sigma * 1.4826 * mad",
        "if |values[i] - m| > threshold, replace values[i] by m",
        "record the filtered value and move to the next index",
        "return the filtered series and the outlier indices",
    ],
    education: {
        intuition:
            "A sliding median ignores a few wild samples, unlike a sliding mean. The Hampel filter pairs that median with the median absolute deviation, a spread estimate that is itself resistant to outliers, and replaces a sample only when it lies many scaled deviations away from its neighborhood. Ordinary noise and genuine edges survive; spikes do not.",
        invariants: [
            "The window is always clipped to the array bounds, so every sample uses only existing neighbors.",
            "A sample is replaced only when its deviation from the window median exceeds sigma * 1.4826 * MAD.",
            "Samples that are not flagged keep their original value exactly.",
            "The filtered array differs from the original only at flagged indices.",
        ],
        correctness:
            "For Gaussian noise the MAD scaled by 1.4826 estimates the standard deviation consistently, so the threshold behaves like a sigma cutoff on a robust z-score. A sample beyond the cutoff is either a rare tail event or a contaminant; replacing it by the local median is the minimum-deviation repair that keeps the local level. Because each decision depends only on the original window and the median is order-independent, the pass is deterministic.",
        complexityRationale:
            "There are n windows, and each one sorts at most w values twice (for the median and for the MAD), costing O(w log w) per window. The filtered array, medians, and thresholds each use O(n) space.",
        uses: [
            "Removing sensor spikes before control or filtering",
            "Cleaning physiological and financial time series",
            "Robust preprocessing for anomaly detection",
            "Edge-preserving denoising in image pipelines",
        ],
        references: [
            "Hampel, Ronchetti, Rousseeuw, and Stahel, Robust Statistics: The Approach Based on Influence Functions, 1986",
            "Pearson, Exploring Data in Engineering, the Sciences, and Medicine, 2011",
        ],
        workedExample:
            "For [1, 1.1, 0.9, 1.05, 12, 0.95, ...] with a window of 5 and sigma 3, the window around 12 is [0.9, 1.05, 12, 0.95, 1.02]. Its median is 1.02 and its MAD is about 0.07, so the threshold is about 0.31. The deviation |12 - 1.02| = 10.98 exceeds it and 12 is replaced by 1.02, while the neighboring values stay untouched.",
    },
};

export default module;
