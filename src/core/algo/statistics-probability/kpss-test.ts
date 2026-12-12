/**
 * kpss-test.ts - KPSS Test for Stationarity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Kwiatkowski-Phillips-Schmidt-Shin test turns the usual unit-root test
 * around: the null hypothesis is that the series is stationary, either around
 * a constant level or around a deterministic trend. It regresses the series on
 * the deterministic terms, accumulates the residuals into partial sums, and
 * measures how far those sums wander from zero. A long-run variance estimate
 * with a Bartlett kernel normalizes the accumulation so the statistic has a
 * known limiting distribution under the null.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * L) for n observations and kernel bandwidth L
 *   Space: O(n) for the residuals and partial sums
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation; the current observation is highlighted.
 *   - Meta carries the residual, the running partial sum, the long-run
 *     variance, and the final statistic with its decision.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface KpssInput {
    values?: number[];
    mode?: "level" | "trend";
    bandwidth?: number;
}

/** Build one bar per observation with the current index highlighted. */
function makeBars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `y${index + 1}=${value.toFixed(3)}`,
        value,
        state: index === active ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** Residuals of the series after the chosen deterministic component. */
function detrendedResiduals(values: number[], mode: "level" | "trend"): number[] {
    const n = values.length;
    if (mode === "level") {
        const mean = values.reduce((a, b) => a + b, 0) / n;
        return values.map((value) => value - mean);
    }
    const meanT = (n - 1) / 2;
    const meanY = values.reduce((a, b) => a + b, 0) / n;
    let sxy = 0;
    let sxx = 0;
    for (let t = 0; t < n; t += 1) {
        sxy += (t - meanT) * ((values[t] ?? 0) - meanY);
        sxx += (t - meanT) * (t - meanT);
    }
    const slope = sxx === 0 ? 0 : sxy / sxx;
    const intercept = meanY - slope * meanT;
    return values.map((value, t) => value - (intercept + slope * t));
}

/** Newey-West long-run variance with a Bartlett kernel. */
function longRunVariance(
    residuals: number[],
    bandwidth: number,
): { variance: number; gammas: number[] } {
    const n = residuals.length;
    const gammas: number[] = [];
    for (let lag = 0; lag <= bandwidth; lag += 1) {
        let sum = 0;
        for (let t = lag; t < n; t += 1) {
            sum += (residuals[t] ?? 0) * (residuals[t - lag] ?? 0);
        }
        gammas.push(sum / n);
    }
    let variance = gammas[0] ?? 0;
    for (let lag = 1; lag <= bandwidth; lag += 1) {
        variance += 2 * (1 - lag / (bandwidth + 1)) * (gammas[lag] ?? 0);
    }
    return { variance, gammas };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KpssInput | null) ?? {};
    const values = Array.isArray(task.values)
        ? task.values.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
        : [0.2, -0.1, 0.3, 0.1, -0.2, 0.4, 0.0, 0.2, -0.1, 0.3];
    const series =
        values.length >= 3 ? values : [0.2, -0.1, 0.3, 0.1, -0.2, 0.4, 0.0, 0.2, -0.1, 0.3];
    const mode: "level" | "trend" = task.mode === "trend" ? "trend" : "level";
    const n = series.length;
    const bandwidth =
        typeof task.bandwidth === "number" && task.bandwidth >= 0
            ? Math.min(n - 1, Math.floor(task.bandwidth))
            : Math.max(1, Math.floor(4 * Math.pow(n / 100, 2 / 9)));

    const residuals = detrendedResiduals(series, mode);
    const partial: number[] = [];
    let running = 0;
    for (const residual of residuals) {
        running += residual;
        partial.push(running);
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(series, -1),
        edges: [],
        description: `KPSS ${mode} test over ${n} observations with bandwidth ${bandwidth}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, mode, bandwidth, step: 0 },
    };
    step += 1;

    for (let t = 0; t < n; t += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(series, t),
            edges: [],
            description: `t=${t + 1}: residual ${(residuals[t] ?? 0).toFixed(4)}, partial sum ${(partial[t] ?? 0).toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                n,
                mode,
                bandwidth,
                index: t,
                residual: residuals[t] ?? 0,
                partialSum: partial[t] ?? 0,
                residuals: residuals.slice(0, t + 1),
                partialSums: partial.slice(0, t + 1),
            },
        };
        step += 1;
    }

    const { variance: lrv, gammas } = longRunVariance(residuals, bandwidth);
    yield {
        stepNumber: step,
        entities: makeBars(series, -1),
        edges: [],
        description: `Bartlett long-run variance ${lrv.toFixed(6)} from ${bandwidth + 1} autocovariances.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n, mode, bandwidth, lrv, gamma0: gammas[0] ?? 0, gammas: gammas.slice() },
    };
    step += 1;

    const squaredSum = partial.reduce((total, value) => total + value * value, 0);
    yield {
        stepNumber: step,
        entities: makeBars(series, -1),
        edges: [],
        description: `Sum of squared partial sums ${squaredSum.toFixed(6)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { n, mode, squaredSum, partialSums: partial.slice() },
    };
    step += 1;

    const statistic =
        lrv > 0 ? squaredSum / (n * n * lrv) : squaredSum === 0 ? 0 : Number.POSITIVE_INFINITY;
    yield {
        stepNumber: step,
        entities: makeBars(series, -1),
        edges: [],
        description: `KPSS statistic ${statistic.toFixed(6)} = sum S^2 / (n^2 * long-run variance).`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n, mode, statistic, squaredSum, lrv },
    };
    step += 1;

    const criticalValue = mode === "level" ? 0.463 : 0.146;
    const reject = statistic > criticalValue;
    yield {
        stepNumber: step,
        entities: makeBars(series, -1),
        edges: [],
        description: `Statistic ${statistic.toFixed(4)} versus 5 percent critical value ${criticalValue}: ${reject ? "reject" : "do not reject"} stationarity.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n, mode, statistic, criticalValue, reject },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(series, -1),
        edges: [],
        description: `Done: ${mode} KPSS statistic ${statistic.toFixed(4)}; the null of ${mode} stationarity is ${reject ? "rejected" : "not rejected"}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, mode, statistic, criticalValue, reject, bandwidth, lrv },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A unit-root test asks whether the data are nonstationary, so failing to reject is weak evidence for stationarity. KPSS reverses the burden: it assumes stationarity and looks for too much wandering. After removing a constant or a trend, the residuals of a stationary series have partial sums that stay near zero, while a random walk pushes them far away. Squaring and summing those partial sums gives a single number that grows when the series is nonstationary.",
        invariants: [
            "The partial sum after t steps equals the sum of the first t residuals.",
            "For a level test the residuals sum to zero; for a trend test they are orthogonal to both one and t.",
            "The statistic is nonnegative because it is a sum of squares divided by a nonnegative variance.",
        ],
        correctness:
            "Write the residuals as e_t and their partial sums as S_t. Under the null that the series is stationary around the deterministic component, e_t is short-memory noise with long-run variance sigma squared, so the scaled sums S_t / (sigma * sqrt(n)) converge to a standard Brownian bridge. The statistic is exactly the sum of the squared scaled sums, so it converges to the integral of the squared Brownian bridge, whose upper tail gives the tabulated critical values. Large values therefore indicate that the partial sums wander more than a stationary series allows.",
        complexityRationale:
            "Forming residuals and partial sums is one linear pass. The Bartlett estimator adds one pass per lag, so the total is O(n * L); storing the residuals and partial sums costs O(n).",
        uses: [
            "Checking whether a time series needs differencing before modeling",
            "Confirming stationarity after detrending or seasonal adjustment",
            "Back-to-back testing with an augmented Dickey-Fuller test, since one test treats stationarity as the null and the other treats a unit root as the null",
        ],
        references: [
            "Kwiatkowski, Phillips, Schmidt, and Shin, Testing the Null Hypothesis of Stationarity against the Alternative of a Unit Root, Journal of Econometrics, 1992",
            "Newey and West, A Simple, Positive Semi-Definite, Heteroskedasticity and Autocorrelation Consistent Covariance Matrix, Econometrica, 1987",
        ],
        workedExample:
            "Take the ten values 0.2, -0.1, 0.3, 0.1, -0.2, 0.4, 0.0, 0.2, -0.1, 0.3 with mean 0.11. The residuals are around plus or minus a tenth, their partial sums oscillate within roughly plus or minus 0.2, the squared sum is small, and the long-run variance is about 0.04, so the statistic lands well below 0.463 and stationarity is not rejected.",
    },
    id: "kpss-test",
    name: "KPSS Stationarity Test",
    category: "statistics-probability",
    complexity: { time: "O(n * L)", space: "O(n)" },
    defaultInput: {
        values: [0.2, -0.1, 0.3, 0.1, -0.2, 0.4, 0.0, 0.2, -0.1, 0.3],
        mode: "level",
    },
    visualType: "array",
    run,
    pseudocode: [
        "regress the series on a constant, or on a constant and a trend",
        "collect the residuals and their cumulative sums",
        "estimate the long-run variance with a Bartlett kernel",
        "accumulate the squared cumulative sums",
        "divide by n squared times the long-run variance",
        "compare the statistic with the critical value",
        "done: report the statistic and the stationarity decision",
    ],
};

export default module;
