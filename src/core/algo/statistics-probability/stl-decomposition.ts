/**
 * stl-decomposition.ts - Seasonal-Trend Decomposition with LOESS
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * STL splits a time series into a smooth trend, a repeating seasonal pattern,
 * and a residual. The seasonal pattern is the average of the detrended series
 * at each phase, centered to mean zero. The trend is a LOESS local-linear
 * smooth of the deseasonalized series. Alternating the two steps a few times
 * separates a slowly varying level from a stable periodic shape, which is why
 * STL is a standard first step in time-series analysis.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n * window) for n points
 *   Space: O(n) for the series and its components
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the series, then each intermediate vector.
 *   - The seasonal pattern appears once per phase and then expanded to n.
 *   - The final frames show the residual and the reconstruction check.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    series?: number[];
    period?: number;
    window?: number;
    iterations?: number;
}

function bars(values: number[], labels: string[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? value.toFixed(3),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** Centered moving average with a clamped window. */
function movingAverage(values: number[], window: number): number[] {
    const half = Math.floor(window / 2);
    return values.map((_value, index) => {
        let sum = 0;
        let count = 0;
        for (let j = Math.max(0, index - half); j <= Math.min(values.length - 1, index + half); j += 1) {
            sum += values[j]!;
            count += 1;
        }
        return sum / count;
    });
}

/** Local-linear LOESS smoother with tricube weights. */
function loess(values: number[], window: number): number[] {
    const n = values.length;
    const k = Math.min(n, Math.max(3, window % 2 === 1 ? window : window + 1));
    return values.map((_value, index) => {
        const neighbors = Array.from({ length: n }, (_unused, j) => j)
            .sort((a, b) => Math.abs(a - index) - Math.abs(b - index) || a - b)
            .slice(0, k);
        const maxDistance = Math.max(...neighbors.map((j) => Math.abs(j - index)), 1e-9);
        let sw = 0;
        let swx = 0;
        let swy = 0;
        let swxx = 0;
        let swxy = 0;
        for (const j of neighbors) {
            const d = Math.abs(j - index) / maxDistance;
            const weight = (1 - d ** 3) ** 3;
            const dx = j - index;
            sw += weight;
            swx += weight * dx;
            swy += weight * values[j]!;
            swxx += weight * dx * dx;
            swxy += weight * dx * values[j]!;
        }
        const denominator = sw * swxx - swx * swx;
        const slope = Math.abs(denominator) < 1e-12 ? 0 : (sw * swxy - swx * swy) / denominator;
        return (swy - slope * swx) / sw;
    });
}

/** The STL generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const series = Array.isArray(task.series) && task.series.length >= 4
        ? task.series.slice()
        : [10.3, 12.0321, 12.8321, 11.4, 10.4679, 10.4679, 13.3, 15.0321, 15.8321, 14.4, 13.4679, 13.4679,
            16.3, 18.0321, 18.8321, 17.4, 16.4679, 16.4679, 19.3, 21.0321, 21.8321, 20.4, 19.4679, 19.4679];
    const n = series.length;
    const period = Math.max(2, Math.min(n, Math.floor(task.period ?? 6)));
    const window = Math.max(3, Math.floor(task.window ?? 7));
    const iterations = Math.max(1, Math.min(5, Math.floor(task.iterations ?? 2)));

    let step = 0;
    const emit = (
        values: number[],
        labels: string[],
        states: EntityState[],
        line: number,
        description: string,
        extra: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: bars(values, labels, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: { n, period, window, iterations, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(series, series.map((_v, i) => `y${i}`), new Array<EntityState>(n).fill("idle"), 0,
        `Read ${n} observations with period ${period}, LOESS window ${window}, and ${iterations} iterations.`,
        { series: series.slice() });

    const initialTrend = movingAverage(series, period);
    yield emit(initialTrend, initialTrend.map((_v, i) => `T${i}`), new Array<EntityState>(n).fill("comparing"), 1,
        "Initial trend: a centered moving average over one full period.",
        { series: series.slice(), trend: initialTrend.slice() });

    const detrended = series.map((value, i) => value - initialTrend[i]!);
    yield emit(detrended, detrended.map((_v, i) => `y-T ${i}`), new Array<EntityState>(n).fill("active"), 2,
        "Detrended series: subtract the moving-average trend from the observations.",
        { series: series.slice(), trend: initialTrend.slice(), detrended: detrended.slice() });

    let trend = initialTrend;
    let pattern = new Array<number>(period).fill(0);
    let seasonal = new Array<number>(n).fill(0);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const detrendedIter = series.map((value, i) => value - trend[i]!);
        const sums = new Array<number>(period).fill(0);
        const counts = new Array<number>(period).fill(0);
        detrendedIter.forEach((value, i) => {
            const phase = i % period;
            sums[phase] = (sums[phase] ?? 0) + value;
            counts[phase] = (counts[phase] ?? 0) + 1;
        });
        const raw = sums.map((sum, phase) => sum / (counts[phase] ?? 1));

        if (iteration === 0) {
            yield emit(raw, raw.map((_v, phase) => `P${phase}`), new Array<EntityState>(period).fill("highlight"), 3,
                "Average the detrended values by phase to obtain the raw seasonal pattern.",
                { pattern: raw.slice() });
        }

        const center = raw.reduce((sum, value) => sum + value, 0) / period;
        pattern = raw.map((value) => value - center);
        if (iteration === 0) {
            yield emit(pattern, pattern.map((_v, phase) => `S${phase}`), new Array<EntityState>(period).fill("sorted"), 4,
                `Center the pattern by subtracting its mean ${center.toFixed(4)}.`,
                { pattern: pattern.slice(), center });
        }

        seasonal = series.map((_value, i) => pattern[i % period]!);
        if (iteration === 0) {
            yield emit(seasonal, seasonal.map((_v, i) => `S${i}`), new Array<EntityState>(n).fill("sorted"), 4,
                "Expand the centered pattern back over every time index.",
                { pattern: pattern.slice(), seasonal: seasonal.slice() });
        }

        const deseasonalized = series.map((value, i) => value - seasonal[i]!);
        if (iteration === 0) {
            yield emit(deseasonalized, deseasonalized.map((_v, i) => `y-S ${i}`), new Array<EntityState>(n).fill("active"), 5,
                "Deseasonalized series: the observations with the seasonal shape removed.",
                { seasonal: seasonal.slice(), deseasonalized: deseasonalized.slice() });
        }

        trend = loess(deseasonalized, window);
        if (iteration === 0) {
            yield emit(trend, trend.map((_v, i) => `T${i}`), new Array<EntityState>(n).fill("comparing"), 6,
                "Update the trend by smoothing the deseasonalized series with LOESS.",
                { trend: trend.slice(), deseasonalized: deseasonalized.slice() });
        }

        const residual = series.map((value, i) => value - trend[i]! - seasonal[i]!);
        if (iteration === 0) {
            yield emit(residual, residual.map((_v, i) => `R${i}`), new Array<EntityState>(n).fill("visited"), 7,
                "Residual: what trend and seasonality together do not explain.",
                { trend: trend.slice(), seasonal: seasonal.slice(), residual: residual.slice() });
        }
    }

    const finalDetrended = series.map((value, i) => value - trend[i]!);
    const finalSums = new Array<number>(period).fill(0);
    const finalCounts = new Array<number>(period).fill(0);
    finalDetrended.forEach((value, i) => {
        const phase = i % period;
        finalSums[phase] = (finalSums[phase] ?? 0) + value;
        finalCounts[phase] = (finalCounts[phase] ?? 0) + 1;
    });
    const finalRaw = finalSums.map((sum, phase) => sum / (finalCounts[phase] ?? 1));
    const finalCenter = finalRaw.reduce((sum, value) => sum + value, 0) / period;
    const finalPattern = finalRaw.map((value) => value - finalCenter);
    yield emit(finalPattern, finalPattern.map((_v, phase) => `S${phase}`), new Array<EntityState>(period).fill("sorted"), 8,
        `Repeat finished: after ${iterations} iterations the centered seasonal pattern is stable.`,
        { pattern: finalPattern.slice() });

    seasonal = series.map((_value, i) => finalPattern[i % period]!);
    const finalResidual = series.map((value, i) => value - trend[i]! - seasonal[i]!);
    const maxError = Math.max(...series.map((value, i) => Math.abs(value - (trend[i]! + seasonal[i]! + finalResidual[i]!))));
    yield emit(finalResidual, finalResidual.map((_v, i) => `R${i}`), new Array<EntityState>(n).fill("visited"), 9,
        `Done: trend plus seasonal plus residual reconstructs the series to within ${maxError.toExponential(2)}.`,
        {
            series: series.slice(), trend: trend.slice(), seasonal: seasonal.slice(),
            residual: finalResidual.slice(), pattern: finalPattern.slice(), maxError,
        });
}

/** The STL module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Most real time series mix a slow drift, a repeating calendar effect, and irregular noise. STL peels them apart in alternation: once an approximate trend is removed, values that share a phase can be averaged into a seasonal shape, and once that shape is removed, a local regression can follow the level more accurately. Repeating the pair lets each estimate improve the other.",
        invariants: [
            "The seasonal pattern has mean zero over one period.",
            "Trend, seasonal, and residual always add back to the observed series.",
            "The trend is a local linear fit and therefore smooth between neighboring points.",
        ],
        correctness:
            "By construction the residual is defined as the series minus the trend minus the seasonal component, so the three components sum to the data exactly. The seasonal pattern is centered by subtracting the mean of the phase averages, which makes its average over a period zero and keeps it from absorbing the level. LOESS solves a weighted least-squares line in a neighborhood of every point, so it reproduces linear trends exactly and is stable under small perturbations of the input.",
        complexityRationale:
            "Each LOESS evaluation examines a window of neighbors, so smoothing n points costs O(n * window). There are a constant number of seasonal steps per iteration, and each iteration stores one vector of n values, giving O(iterations * n * window) time and O(n) space.",
        uses: [
            "Preparing economic and sensor series for forecasting",
            "Removing calendar effects before anomaly detection",
            "Exploratory analysis of long environmental records",
        ],
        references: [
            "R. B. Cleveland, W. S. Cleveland, J. E. McRae, and I. Terpenning, STL: A Seasonal-Trend Decomposition Procedure Based on LOESS, Journal of Official Statistics, 1990",
            "W. S. Cleveland, Robust Locally Weighted Regression and Smoothing Scatterplots, JASA, 1979",
        ],
        workedExample:
            "Take a series that rises by 0.5 per step and repeats a six-point wave. The moving average over six points removes most of the wave and leaves the rising level. Subtracting that level exposes the wave, whose phase averages are roughly the six wave heights. Centering them removes any leftover offset, and a LOESS pass on the deseasonalized values recovers a straight trend almost exactly.",
    },
    id: "stl-decomposition",
    name: "STL Decomposition",
    category: "statistics-probability",
    complexity: { time: "O(iterations * n * window)", space: "O(n)" },
    defaultInput: {
        series: [10.3, 12.0321, 12.8321, 11.4, 10.4679, 10.4679, 13.3, 15.0321, 15.8321, 14.4, 13.4679, 13.4679,
            16.3, 18.0321, 18.8321, 17.4, 16.4679, 16.4679, 19.3, 21.0321, 21.8321, 20.4, 19.4679, 19.4679],
        period: 6,
        window: 7,
        iterations: 2,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the series, period, LOESS window, and iterations",
        "estimate the initial trend with a centered moving average",
        "subtract the trend to get the detrended series",
        "average the detrended series by phase to get the seasonal pattern",
        "center the seasonal pattern to have mean zero",
        "subtract the seasonal pattern to get the deseasonalized series",
        "smooth the deseasonalized series with LOESS to update the trend",
        "form the residual as series minus trend minus seasonal",
        "repeat the seasonal and trend updates for the chosen iterations",
        "done: report trend, seasonal, and residual components",
    ],
};

export default module;
