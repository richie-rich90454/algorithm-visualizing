/**
 * diebold-mariano-test.ts - Diebold-Mariano Forecast Comparison
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given two forecasters and their per-period losses, the Diebold-Mariano test
 * asks whether the average loss difference is distinguishable from zero. It
 * forms the differential d_t = lossA_t - lossB_t, estimates the variance of its
 * mean with a Newey-West style sum of autocovariances (forecast errors are
 * usually serially correlated), and reports the standardized statistic with a
 * two-sided normal p-value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * h) for n periods and h autocovariance lags
 *   Space: O(n) for the differential series and displayed bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per period shows |d_t|; the label carries the signed value.
 *   - meta records the running mean, each autocovariance, and the final DM
 *     statistic with its p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DmInput {
    lossA?: number[];
    lossB?: number[];
    horizon?: number;
}

/** Error function via the Abramowitz-Stegun 7.1.26 rational approximation. */
function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

/** Two-sided normal tail probability. */
function twoSided(z: number): number {
    return 1 - erf(Math.abs(z) / Math.SQRT2);
}

/** Bars for the differentials seen so far. */
function makeBars(diffs: number[], active: number): VisualEntity[] {
    return diffs.map((d, index) => {
        let state: EntityState = "idle";
        if (index === active) {
            state = "active";
        } else if (index < active) {
            state = "visited";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${d >= 0 ? "+" : ""}${d.toFixed(3)}`,
            value: Math.abs(d),
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, signed: d, magnitude: Math.abs(d) },
        };
    });
}

/** Diebold-Mariano generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DmInput | null) ?? {};
    const rawA = Array.isArray(task.lossA) ? task.lossA : [2.1, 1.8, 2.5, 2.2, 1.9, 2.8, 2.4, 2.0, 2.6, 2.3];
    const rawB = Array.isArray(task.lossB) ? task.lossB : [2.3, 2.0, 2.4, 2.5, 2.1, 2.6, 2.7, 2.2, 2.5, 2.4];
    const n = Math.min(rawA.length, rawB.length);
    const horizon = Math.max(1, Math.min(typeof task.horizon === "number" ? Math.floor(task.horizon) : 3, Math.max(1, n - 1)));

    const diffs: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Comparing two forecasters over ${n} periods with ${horizon} autocovariance lags.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, horizon },
    };
    step += 1;

    for (let t = 0; t < n; t += 1) {
        const a = rawA[t] ?? 0;
        const b = rawB[t] ?? 0;
        diffs.push(a - b);
        yield {
            stepNumber: step,
            entities: makeBars(diffs, t),
            edges: [],
            description: `Period ${t}: lossA ${a.toFixed(3)} minus lossB ${b.toFixed(3)} gives d = ${(a - b).toFixed(3)}.`,
            codeLineNumber: 0,
            layout: "array",
            meta: { t, lossA: a, lossB: b, d: a - b, diffs: [...diffs] },
        };
        step += 1;
    }

    const mean = n > 0 ? diffs.reduce((sum, d) => sum + d, 0) / n : 0;
    yield {
        stepNumber: step,
        entities: makeBars(diffs, -1),
        edges: [],
        description: `Mean differential is ${mean.toFixed(6)}; a negative value favors forecaster A.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, mean },
    };
    step += 1;

    const centered = diffs.map((d) => d - mean);
    const gammas: number[] = [];
    for (let k = 0; k < horizon; k += 1) {
        let sum = 0;
        for (let t = k; t < n; t += 1) {
            sum += (centered[t] ?? 0) * (centered[t - k] ?? 0);
        }
        const gamma = n > 0 ? sum / n : 0;
        gammas.push(gamma);
        yield {
            stepNumber: step,
            entities: makeBars(diffs, -1),
            edges: [],
            description: `Lag ${k} autocovariance is ${gamma.toFixed(8)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { lag: k, gamma, gammas: [...gammas] },
        };
        step += 1;
    }

    const longRun = gammas.reduce((sum, gamma, k) => sum + (k === 0 ? gamma : 2 * (1 - k / horizon) * gamma), 0);
    const variance = n > 0 ? longRun / n : 0;
    yield {
        stepNumber: step,
        entities: makeBars(diffs, -1),
        edges: [],
        description: `Variance of the mean is ${variance.toFixed(8)} from long-run variance ${longRun.toFixed(8)} over n = ${n}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { longRun, variance, n },
    };
    step += 1;

    const standardError = Math.sqrt(Math.max(variance, 0));
    const degenerate = n < 2 || !(standardError > 1e-6);
    const dm = degenerate ? 0 : mean / standardError;
    yield {
        stepNumber: step,
        entities: makeBars(diffs, -1),
        edges: [],
        description: `DM statistic = ${mean.toFixed(6)} / ${standardError.toFixed(6)} = ${dm.toFixed(6)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { mean, standardError, dm },
    };
    step += 1;

    const pValue = twoSided(dm);
    yield {
        stepNumber: step,
        entities: makeBars(diffs, -1),
        edges: [],
        description: `Two-sided p-value for |DM| = ${Math.abs(dm).toFixed(6)} is ${pValue.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { dm, pValue },
    };
    step += 1;

    const better = mean < 0 ? "A" : mean > 0 ? "B" : "tie";
    yield {
        stepNumber: step,
        entities: makeBars(diffs, n),
        edges: [],
        description: `Done: DM ${dm.toFixed(4)}, p ${pValue.toFixed(4)}; lower average loss for forecaster ${better}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, horizon, mean, dm, pValue, better },
    };
}

/** Diebold-Mariano module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two forecasters can look different on average just by luck. The DM test asks whether the average loss gap is large compared with how noisy that gap is. Because forecast errors cluster, the noise estimate adds autocovariances at short lags instead of using the plain sample variance, which would overstate significance.",
        invariants: [
            "The differential series is the elementwise difference of the two loss series.",
            "The variance estimate is the long-run variance divided by the sample size.",
            "The statistic is zero exactly when the mean differential is zero.",
        ],
        correctness:
            "Under the null that both forecasts have equal expected loss, the mean differential has expectation zero and variance approximately (gamma0 + 2 sum of (1 - k/h) gamma_k)/n by the Bartlett-weighted long-run variance expansion. Dividing the mean by its estimated standard error yields an asymptotically standard normal variable, so the two-sided tail gives the reported p-value.",
        complexityRationale:
            "Computing h autocovariances each costs O(n), so the total is O(n * h). The differential series and one bar per period are the only storage, O(n).",
        uses: [
            "Choosing between two forecasting models on economic or demand series",
            "Comparing baseline and learned predictors in time series benchmarks",
            "Testing whether a new model's error reduction is statistically real",
        ],
        references: [
            "Diebold and Mariano, Comparing Predictive Accuracy, Journal of Business & Economic Statistics, 1995",
            "Newey and West, A Simple Positive Semi-Definite Heteroskedasticity and Autocorrelation Consistent Covariance Matrix, Econometrica 1987",
        ],
        workedExample:
            "For squared-error losses [1, 4, 9] and [2, 2, 2] the differentials are [-1, 2, 7] with mean 8/3. The lag-0 autocovariance is about 13.56 and the lag-1 term is negative, so the long-run variance is smaller than the naive variance and the DM statistic is large and positive, favoring forecaster B.",
    },
    id: "diebold-mariano-test",
    name: "Diebold-Mariano Forecast Test",
    category: "statistics-probability",
    complexity: { time: "O(n * h)", space: "O(n)" },
    defaultInput: {
        lossA: [2.1, 1.8, 2.5, 2.2, 1.9, 2.8, 2.4, 2.0, 2.6, 2.3],
        lossB: [2.3, 2.0, 2.4, 2.5, 2.1, 2.6, 2.7, 2.2, 2.5, 2.4],
        horizon: 3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "form the loss differential series d_t = lossA_t - lossB_t",
        "compute the mean differential",
        "compute the autocovariance of d for lags 0 to h - 1",
        "estimate the variance of the mean from Bartlett-weighted autocovariances",
        "compute the DM statistic as the mean divided by its standard error",
        "compute the two-sided p-value from the standard normal distribution",
        "done: report the statistic, the p-value, and the better forecast",
    ],
};

export default module;
