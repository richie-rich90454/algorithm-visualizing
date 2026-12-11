/**
 * hurst-exponent.ts - Hurst Exponent by Rescaled Range Analysis
 *
 * The rescaled range of a time series grows like the window size raised to the
 * Hurst exponent. For each window size the series is cut into consecutive
 * chunks, each chunk is centered and cumulated, and its range is divided by its
 * standard deviation. A least-squares line through log size against log ratio
 * gives H. The demo series comes from a seeded generator.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function makePoints(
    points: Array<{ size: number; logN: number; logRS: number }>,
    done: boolean,
): VisualEntity[] {
    return points.map((point) => ({
        id: `point-${point.size}`,
        type: "node" as const,
        label: `${point.size}`,
        value: [point.logN, point.logRS],
        state: (done ? "sorted" : "visited") as EntityState,
        x: point.logN,
        y: point.logRS,
        width: 0,
        height: 0,
        metadata: { size: point.size, logN: point.logN, logRS: point.logRS },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { series?: number[]; seed?: number; length?: number } | null) ?? {};
    const length = Math.max(8, Math.floor(typeof task.length === "number" ? task.length : 128));
    let series: number[];
    if (Array.isArray(task.series)) {
        series = task.series.map(Number);
    } else {
        const rng = mulberry32(typeof task.seed === "number" ? task.seed : 2024);
        series = [0];
        for (let index = 1; index < length; index += 1) {
            series.push((series[index - 1] ?? 0) + (rng() - 0.5));
        }
    }
    const total = series.length;
    const sizes: number[] = [];
    for (let size = 8; size * 2 <= total; size *= 2) {
        sizes.push(size);
    }
    if (sizes.length < 2 && total >= 4) {
        sizes.push(Math.floor(total / 2));
    }

    const points: Array<{ size: number; logN: number; logRS: number }> = [];
    let step = 0;
    yield {
        stepNumber: step,
        entities: makePoints(points, false),
        edges: [],
        description: `Rescaled range analysis on ${total} observations with window sizes ${sizes.join(", ")}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { length: total, windowSizes: sizes.slice(), H: 0, series: series.slice() },
    };
    step += 1;

    let hurst = 0;
    for (const size of sizes) {
        yield {
            stepNumber: step,
            entities: makePoints(points, false),
            edges: [],
            description: `Processing window size ${size}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { windowSize: size, H: Number(hurst.toFixed(6)) },
        };
        step += 1;

        const chunks = Math.floor(total / size);
        yield {
            stepNumber: step,
            entities: makePoints(points, false),
            edges: [],
            description: `Split the series into ${chunks} consecutive chunks of length ${size}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { windowSize: size, chunks },
        };
        step += 1;

        const first = series.slice(0, size);
        const mean = first.reduce((sum, value) => sum + value, 0) / Math.max(1, first.length);
        let running = 0;
        const deviations = first.map((value) => {
            running += value - mean;
            return Number(running.toFixed(6));
        });
        yield {
            stepNumber: step,
            entities: makePoints(points, false),
            edges: [],
            description: `First chunk is centered at ${mean.toFixed(4)} and cumulated from ${Math.min(...deviations).toFixed(3)} to ${Math.max(...deviations).toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { windowSize: size, mean: Number(mean.toFixed(6)), deviations: deviations.slice() },
        };
        step += 1;

        const ranges: number[] = [];
        const deviations2: number[] = [];
        for (let chunk = 0; chunk < chunks; chunk += 1) {
            const segment = series.slice(chunk * size, (chunk + 1) * size);
            const chunkMean =
                segment.reduce((sum, value) => sum + value, 0) / Math.max(1, segment.length);
            let cumulative = 0;
            let min = 0;
            let max = 0;
            for (const value of segment) {
                cumulative += value - chunkMean;
                min = Math.min(min, cumulative);
                max = Math.max(max, cumulative);
            }
            const variance =
                segment.reduce((sum, value) => sum + (value - chunkMean) ** 2, 0) /
                Math.max(1, segment.length);
            const sd = Math.sqrt(variance);
            ranges.push(Number((max - min).toFixed(6)));
            deviations2.push(Number(sd.toFixed(6)));
        }
        yield {
            stepNumber: step,
            entities: makePoints(points, false),
            edges: [],
            description: `Recorded the range and standard deviation of each of the ${chunks} chunks.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { windowSize: size, ranges: ranges.slice(), standardDeviations: deviations2.slice() },
        };
        step += 1;

        let ratioSum = 0;
        for (let chunk = 0; chunk < chunks; chunk += 1) {
            const sd = deviations2[chunk] ?? 0;
            if (sd > 0) {
                ratioSum += (ranges[chunk] ?? 0) / sd;
            }
        }
        const meanRatio = ratioSum / Math.max(1, chunks);
        const logN = Math.log(size);
        const logRS = Math.log(Math.max(1e-12, meanRatio));
        points.push({ size, logN: Number(logN.toFixed(6)), logRS: Number(logRS.toFixed(6)) });
        yield {
            stepNumber: step,
            entities: makePoints(points, false),
            edges: [],
            description: `Average rescaled range at size ${size} is ${meanRatio.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { windowSize: size, meanRatio: Number(meanRatio.toFixed(6)), logN, logRS },
        };
        step += 1;
    }

    if (points.length >= 2) {
        const meanX = points.reduce((sum, point) => sum + point.logN, 0) / points.length;
        const meanY = points.reduce((sum, point) => sum + point.logRS, 0) / points.length;
        let sxx = 0;
        let sxy = 0;
        for (const point of points) {
            sxx += (point.logN - meanX) ** 2;
            sxy += (point.logN - meanX) * (point.logRS - meanY);
        }
        hurst = sxx > 1e-12 ? sxy / sxx : 0;
    }

    yield {
        stepNumber: step,
        entities: makePoints(points, false),
        edges: [],
        description: `Least-squares slope of log ratio against log size is H = ${hurst.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { H: Number(hurst.toFixed(6)), points: points.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePoints(points, true),
        edges: [],
        description: `Hurst exponent ${hurst.toFixed(4)}: below one half mean reverts, near one half is random, above one half trends.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { H: Number(hurst.toFixed(6)), points: points.length },
    };
}

/** The Hurst exponent module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A random walk wanders, but its range grows with the square root of time. A trending series stretches faster, and a mean-reverting series stretches slower. Rescaled range analysis measures that growth: it compares each chunk's peak-to-trough swing with its own volatility, then reads the exponent from the slope of the log-log line.",
        invariants: [
            "Every chunk is centered on its own mean before the cumulative sum is formed.",
            "The rescaled range is a ratio, so it does not depend on the units of the series.",
            "The exponent is the least-squares slope of log ratio on log size.",
        ],
        correctness:
            "For self-similar processes the expected rescaled range scales as size to the power H, so log ratio is linear in log size with slope H. Averaging the ratio over chunks reduces noise, and ordinary least squares recovers the slope that minimizes squared error. Values near one half indicate independent increments, above one half persistence, and below one half antipersistence.",
        complexityRationale:
            "For each of O(log n) window sizes the chunks together cover the series once, so the total work is O(n log n). The series and the accumulated log points need O(n) space.",
        uses: [
            "Detecting long memory in network traffic and finance",
            "Characterizing roughness in hydrology and geophysics",
            "Comparing persistence across biological signals",
        ],
        references: [
            "Hurst, Long-Term Storage Capacity of Reservoirs, 1951",
            "Mandelbrot and Wallis, Robustness of the Rescaled Range, 1969",
            "Peters, Fractal Market Analysis, 1994",
        ],
        workedExample:
            "On a random walk of length 128 the four window sizes 8, 16, 32, and 64 give rescaled ranges that roughly double as the size doubles. The log-log slope is therefore close to one half. Replacing the walk with a steady upward ramp makes the range grow almost linearly and pushes H toward one.",
    },
    id: "hurst-exponent",
    name: "Hurst Exponent",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { length: 128, seed: 2024 },
    visualType: "point",
    run,
    pseudocode: [
        "read the series and choose the window sizes",
        "for each window size",
        "split the series into consecutive chunks",
        "subtract the chunk mean and form the cumulative sum",
        "record the range and the standard deviation of each chunk",
        "average the range over standard deviation across chunks",
        "fit a line to log size against log ratio; its slope is H",
        "done: report the Hurst exponent",
    ],
};

export default module;
