/**
 * theta-method.ts - Theta Method Forecasting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The theta method decomposes a time series into theta lines. A theta line of
 * parameter theta is theta times the original series plus one minus theta
 * times a smoothed version, and the theta-zero line is just the least-squares
 * straight line through the data. Each theta line is forecast with simple
 * exponential smoothing whose weight is chosen to minimize one-step squared
 * error, and the theta-zero and theta-two forecasts are averaged. The method
 * is the non-seasonal Theta0 variant that won the M3 forecasting competition.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * A * H) for n observations, A candidate weights, and horizon H
 *   Space: O(n + H) for the fitted lines and forecasts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the observed series; forecast bars are appended when computed.
 *   - The active bar or forecast is yellow; settled values are green.
 *   - meta carries the fitted line, theta lines, chosen weights, and forecasts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Line {
    slope: number;
    intercept: number;
}

/** Ordinary least squares fit of a series against its time index. */
export function ols(series: number[]): Line {
    const n = series.length;
    if (n === 0) {
        return { slope: 0, intercept: 0 };
    }
    const meanT = (n - 1) / 2;
    const meanY = series.reduce((sum, value) => sum + value, 0) / n;
    let num = 0;
    let den = 0;
    for (let t = 0; t < n; t += 1) {
        const dt = t - meanT;
        num += dt * ((series[t] ?? 0) - meanY);
        den += dt * dt;
    }
    const slope = den > 0 ? num / den : 0;
    return { slope, intercept: meanY - slope * meanT };
}

interface SesResult {
    fitted: number[];
    sse: number;
    forecast: number[];
    level: number;
}

/** Simple exponential smoothing with a fixed weight, forecasting a flat horizon. */
export function ses(values: number[], alpha: number, horizon: number): SesResult {
    let level = values[0] ?? 0;
    const fitted: number[] = [level];
    let sse = 0;
    for (let t = 1; t < values.length; t += 1) {
        const y = values[t] ?? 0;
        fitted.push(level);
        sse += (y - level) * (y - level);
        level = alpha * y + (1 - alpha) * level;
    }
    return { fitted, sse, forecast: Array.from({ length: horizon }, () => level), level };
}

/** Grid search for the smoothing weight with the smallest one-step squared error. */
export function chooseAlpha(values: number[], horizon: number): { alpha: number; result: SesResult } {
    let bestAlpha = 0.5;
    let best = ses(values, bestAlpha, horizon);
    for (let k = 1; k <= 19; k += 1) {
        const alpha = k * 0.05;
        const candidate = ses(values, alpha, horizon);
        if (candidate.sse < best.sse - 1e-12) {
            bestAlpha = alpha;
            best = candidate;
        }
    }
    return { alpha: bestAlpha, result: best };
}

/** Build bar entities for the observed series and any forecasts. */
function makeBars(
    series: number[],
    forecasts: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    const bars: VisualEntity[] = series.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(2),
        value,
        state: done ? "sorted" : index === active ? "comparing" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: "observed" },
    }));
    forecasts.forEach((value, index) => {
        bars.push({
            id: `forecast-${index}`,
            type: "bar" as const,
            label: value.toFixed(2),
            value,
            state: done ? "sorted" : "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: series.length + index, role: "forecast" },
        });
    });
    return bars;
}

/** The Theta method generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { series?: number[]; horizon?: number; theta?: number } | null) ?? {};
    const series =
        Array.isArray(task.series) && task.series.length >= 3
            ? task.series.map((value) => Number(value))
            : [3, 5, 4, 6, 7, 6, 8, 9, 8, 10];
    const horizon = Math.min(12, Math.max(1, Math.floor(Number(task.horizon ?? 3)) || 3));
    const theta = typeof task.theta === "number" ? task.theta : 2;
    const n = series.length;

    const line = ols(series);
    const lineValues = series.map((_, t) => line.intercept + line.slope * t);
    const thetaZero = lineValues;
    const thetaLine = series.map((value, t) => theta * value + (1 - theta) * (lineValues[t] ?? 0));
    const chosenZero = chooseAlpha(thetaZero, horizon);
    const chosenTheta = chooseAlpha(thetaLine, horizon);
    const forecasts = chosenZero.result.forecast.map(
        (value, index) => 0.5 * (value + (chosenTheta.result.forecast[index] ?? 0)),
    );

    const meta = (extra: Record<string, number | boolean | number[]> = {}) => ({
        series: [...series],
        horizon,
        theta,
        slope: line.slope,
        intercept: line.intercept,
        lineValues: [...lineValues],
        thetaZero: [...thetaZero],
        thetaLine: [...thetaLine],
        alphaZero: chosenZero.alpha,
        alphaTheta: chosenTheta.alpha,
        sseZero: chosenZero.result.sse,
        sseTheta: chosenTheta.result.sse,
        levelZero: chosenZero.result.level,
        levelTheta: chosenTheta.result.level,
        forecasts: [...forecasts],
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(series, [], -1, false),
        edges: [],
        description: `Theta method on ${n} observations with horizon ${horizon} and theta = ${theta}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(series, [], -1, false),
        edges: [],
        description: `Least-squares line: ${line.intercept.toFixed(3)} + ${line.slope.toFixed(3)} t.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(thetaZero, [], -1, false),
        edges: [],
        description: `Theta-zero line equals the fitted line, from ${thetaZero[0]?.toFixed(3)} to ${thetaZero[n - 1]?.toFixed(3)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(thetaLine, [], -1, false),
        edges: [],
        description: `Theta line with theta = ${theta} mixes the series and the fitted line.`,
        codeLineNumber: 3,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(thetaZero, [], -1, false),
        edges: [],
        description: `Best weight for the theta-zero line: alpha = ${chosenZero.alpha.toFixed(2)} with SSE ${chosenZero.result.sse.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: meta({ activeLine: 0 }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(thetaLine, [], -1, false),
        edges: [],
        description: `Best weight for the theta line: alpha = ${chosenTheta.alpha.toFixed(2)} with SSE ${chosenTheta.result.sse.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: meta({ activeLine: 1 }),
    };
    step += 1;

    for (let t = 0; t < n; t += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(thetaZero, [], t, false),
            edges: [],
            description: `Theta-zero smoothing at t = ${t}: fitted ${(chosenZero.result.fitted[t] ?? 0).toFixed(3)}, level ${chosenZero.result.level.toFixed(3)} at the end.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta({ t, activeLine: 0 }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(thetaLine, [], t, false),
            edges: [],
            description: `Theta smoothing at t = ${t}: fitted ${(chosenTheta.result.fitted[t] ?? 0).toFixed(3)}, level ${chosenTheta.result.level.toFixed(3)} at the end.`,
            codeLineNumber: 6,
            layout: "array",
            meta: meta({ t, activeLine: 1 }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(series, forecasts, -1, false),
        edges: [],
        description: `Average of the two smoothed forecasts: ${forecasts.map((v) => v.toFixed(3)).join(", ")}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: meta({ combined: true }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(series, forecasts, -1, true),
        edges: [],
        description: `Done: theta forecast over ${horizon} step(s) with alpha ${chosenZero.alpha.toFixed(2)} and ${chosenTheta.alpha.toFixed(2)}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: meta({ done: true }),
    };
}

/** The Theta method module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A noisy series contains both a slow trend and fast wiggles. The theta line stretches the series away from a straight line when theta exceeds one, while theta equal to zero keeps only the line. Smoothing each line separately and averaging the forecasts balances trend-following against responsiveness, which is why the method is both simple and competitive.",
        invariants: [
            "The theta-zero line is exactly the least-squares line through the data.",
            "The theta line equals the original series when theta is one.",
            "Each smoothing weight lies between zero and one, so the level is a convex combination of past values.",
            "The final forecast is the average of the two smoothed forecasts, one per theta line.",
        ],
        correctness:
            "For a fixed theta the theta line is an affine function of the data, so its one-step smoothing errors are well defined and the grid search finds the weight with the smallest sum of squares among the candidates. Simple exponential smoothing is the optimal forecaster for a local-level model, and the average of the two theta-line forecasts is the Theta0 combination recommended by Assimakopoulos and Nikolopoulos. On a constant series every line is constant, the smoothing level stays at that constant, and the forecast reproduces it exactly.",
        complexityRationale:
            "There are A candidate weights, each requiring an O(n) smoothing pass over two theta lines, and producing an O(H) forecast, for O(n A H) time overall. The fitted and forecast vectors are O(n + H) space.",
        uses: [
            "Short-term demand and sales forecasting",
            "Benchmarking more elaborate forecasting pipelines",
            "Intermittent or noisy business series that need a robust baseline",
        ],
        references: [
            "Assimakopoulos and Nikolopoulos, The Theta Model: A Decomposition Approach to Forecasting, International Journal of Forecasting, 2000",
            "Hyndman and Athanasopoulos, Forecasting: Principles and Practice, 3rd edition, OTexts, 2021",
            "Makridakis, Hibon, and others, The M3 Competition: Results, Conclusions and Implications, International Journal of Forecasting, 2000",
        ],
        workedExample:
            "For the series 3, 5, 4, 6, 7, 6, 8, 9, 8, 10 the least-squares slope is about 0.75. The theta-two line exaggerates the wiggles around that line, its best smoothing weight is larger than the theta-zero one, and the averaged three-step forecast continues near 10 rather than flattening immediately.",
    },
    id: "theta-method",
    name: "Theta Method",
    category: "statistics-probability",
    complexity: { time: "O(n * A * H)", space: "O(n + H)" },
    defaultInput: { series: [3, 5, 4, 6, 7, 6, 8, 9, 8, 10], horizon: 3, theta: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "read the time series, the horizon, and the theta parameter",
        "fit a least-squares line to the series",
        "form the theta-zero line as the fitted line",
        "form the theta line as theta times the series plus one minus theta times the line",
        "for each theta line choose the smoothing weight that minimizes one-step squared error",
        "run simple exponential smoothing on the theta-zero line",
        "run simple exponential smoothing on the theta line",
        "average the two forecasts over the horizon",
        "done: report the combined forecast",
    ],
};

export default module;
