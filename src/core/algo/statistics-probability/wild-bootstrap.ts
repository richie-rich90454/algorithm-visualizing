/**
 * wild-bootstrap.ts - Wild Bootstrap for a Regression Slope
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The wild bootstrap handles heteroskedastic regression errors by keeping the
 * fitted values and flipping the sign of each residual with a random weight.
 * For each replicate it builds a synthetic response y* = X beta hat + e * w,
 * where w is a Rademacher draw in {-1, +1}, refits least squares, and records
 * the slope. The spread of those slopes estimates the sampling variability of
 * the slope without assuming constant error variance. A seeded generator makes
 * the whole procedure reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B * n) for B replicates of n observations
 *   Space: O(B * n) for the recorded weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per bootstrap slope, with the current replicate highlighted.
 *   - After the interval is formed, bars inside it turn green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Small deterministic 32-bit PRNG. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function fitLine(xs: number[], ys: number[]): { slope: number; intercept: number; residuals: number[] } {
    const n = xs.length;
    const xMean = xs.reduce((sum, value) => sum + value, 0) / n;
    const yMean = ys.reduce((sum, value) => sum + value, 0) / n;
    let sxx = 0;
    let sxy = 0;
    for (let index = 0; index < n; index += 1) {
        const dx = (xs[index] ?? 0) - xMean;
        sxx += dx * dx;
        sxy += dx * ((ys[index] ?? 0) - yMean);
    }
    const slope = sxx === 0 ? 0 : sxy / sxx;
    const intercept = yMean - slope * xMean;
    const residuals = ys.map((value, index) => value - (intercept + slope * (xs[index] ?? 0)));
    return { slope, intercept, residuals };
}

function makeBars(
    slopes: number[],
    current: number,
    ciLower: number,
    ciUpper: number,
    hasInterval: boolean,
): VisualEntity[] {
    return slopes.map((slope, index) => {
        let state: EntityState = "idle";
        if (hasInterval) {
            state = slope >= ciLower && slope <= ciUpper ? "sorted" : "unvisited";
        }
        if (index === current) {
            state = "comparing";
        }
        return {
            id: `slope-${index}`,
            type: "bar" as const,
            label: `b${index + 1}: ${slope.toFixed(4)}`,
            value: slope,
            state,
            x: index,
            y: slope,
            width: 0,
            height: 0,
            metadata: { index, slope },
        };
    });
}

/** The wild bootstrap generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            xs?: number[];
            ys?: number[];
            resamples?: number;
            seed?: number;
            alpha?: number;
        } | null
    ) ?? {};
    const xs =
        Array.isArray(task.xs) && task.xs.length > 1
            ? task.xs.map(Number).filter(Number.isFinite)
            : [1, 2, 3, 4, 5, 6, 7, 8];
    const ys =
        Array.isArray(task.ys) && task.ys.length === xs.length
            ? task.ys.map(Number).filter(Number.isFinite)
            : [2.2, 3.7, 6.4, 7.6, 10.3, 11.8, 14.2, 15.9];
    const resamples = Math.min(200, Math.max(2, Math.floor(Number(task.resamples ?? 40)) || 40));
    const seed = Math.floor(Number(task.seed ?? 5)) || 5;
    const alpha = Number.isFinite(Number(task.alpha))
        ? Math.min(0.5, Math.max(0.01, Number(task.alpha)))
        : 0.05;
    const random = mulberry32(seed);
    const { slope, intercept, residuals } = fitLine(xs, ys);
    const slopes: number[] = [];
    const weightsHistory: number[][] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        current: number,
        extra: Record<string, number | string | boolean | number[]> = {},
        interval?: { lower: number; upper: number },
    ): VisualFrame => {
        const hasInterval = interval !== undefined;
        const lower = interval?.lower ?? 0;
        const upper = interval?.upper ?? 0;
        return {
            stepNumber: step,
            entities: makeBars(slopes, current, lower, upper, hasInterval),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                slopeHat: slope,
                interceptHat: intercept,
                residuals: [...residuals],
                slopes: [...slopes],
                seed,
                alpha,
                resamples,
                ciLower: lower,
                ciUpper: upper,
                hasInterval,
                ...extra,
            },
        };
    };

    yield frame(
        `Fit the least squares line: slope ${slope.toFixed(4)}, intercept ${intercept.toFixed(4)}.`,
        0,
        -1,
    );
    step += 1;

    for (let replicate = 0; replicate < resamples; replicate += 1) {
        yield frame(`Replicate ${replicate + 1} of ${resamples}.`, 1, replicate);
        step += 1;

        const weights = xs.map(() => (random() < 0.5 ? -1 : 1));
        weightsHistory.push(weights);
        yield frame("Draw a Rademacher weight for every observation.", 2, replicate, {
            weights: [...weights],
        });
        step += 1;

        const yStar = xs.map(
            (x, index) => intercept + slope * x + (residuals[index] ?? 0) * (weights[index] ?? 0),
        );
        yield frame("Build the wild response y* = fitted value plus the signed residual.", 3, replicate, {
            weights: [...weights],
            yStar: [...yStar],
        });
        step += 1;

        const refit = fitLine(xs, yStar);
        slopes.push(refit.slope);
        yield frame(`Refit and record slope ${refit.slope.toFixed(4)}.`, 4, replicate, {
            weights: [...weights],
        });
        step += 1;
    }

    const sorted = [...slopes].sort((a, b) => a - b);
    yield frame("Sort the recorded bootstrap slopes.", 5, -1, { sortedSlopes: [...sorted] });
    step += 1;

    const lowerIndex = Math.min(sorted.length - 1, Math.floor((alpha / 2) * sorted.length));
    const upperIndex = Math.max(0, Math.min(sorted.length - 1, Math.ceil((1 - alpha / 2) * sorted.length) - 1));
    const ciLower = sorted[lowerIndex] ?? 0;
    const ciUpper = sorted[upperIndex] ?? 0;
    yield frame(
        `Percentile interval at ${(100 * (1 - alpha)).toFixed(0)} percent: [${ciLower.toFixed(4)}, ${ciUpper.toFixed(4)}].`,
        6,
        -1,
        { sortedSlopes: [...sorted] },
        { lower: ciLower, upper: ciUpper },
    );
    step += 1;

    yield frame(
        `Done: ${resamples} wild bootstrap slopes with weights recorded for verification.`,
        7,
        -1,
        { weightsHistory: weightsHistory.map((row) => [...row]), sortedSlopes: [...sorted] },
        { lower: ciLower, upper: ciUpper },
    );
}

/** The wild bootstrap module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordinary residual bootstrapping assumes that every observation has the same error variance. When the noise grows with the predictor, resampling raw residuals misrepresents the uncertainty. The wild bootstrap instead keeps each residual attached to its own observation and randomly flips its sign. Observations with large residuals therefore stay large in every replicate, and the resulting slope distribution reflects the actual error pattern.",
        invariants: [
            "The fitted values are held fixed across replicates.",
            "Each synthetic response uses exactly one signed residual per observation.",
            "The Rademacher weights have mean zero and variance one.",
        ],
        correctness:
            "Conditional on the data, each wild response has the same conditional mean as the fitted model, because the weights have mean zero. Its conditional variance at observation i is the squared residual there, which estimates the local error variance. Refitting recovers the sampling distribution of the slope under heteroskedasticity, and the percentile interval inverts that distribution.",
        complexityRationale:
            "Fitting the line costs O(n), and each replicate refits in O(n), so B replicates cost O(B n). The weights history stores n numbers per replicate, giving O(B n) space; the slopes themselves need only O(B).",
        uses: [
            "Confidence intervals for regression coefficients under heteroskedasticity",
            "Robust inference in econometrics when standard errors are unreliable",
            "Checking the stability of a fitted slope",
        ],
        references: [
            "Wu, Jackknife, Bootstrap and Other Resampling Methods in Regression Analysis, Annals of Statistics, 1986",
            "Efron and Tibshirani, An Introduction to the Bootstrap, Chapter 9",
        ],
        workedExample:
            "With eight points and a fitted slope of 2, one replicate might draw weights (+1, -1, +1, +1, -1, +1, +1, -1). Each residual keeps its magnitude but flips sign where the weight is -1. Refitting the perturbed responses gives a slope near 1.8. Repeating this many times produces a spread that widens where the residuals are large.",
    },
    id: "wild-bootstrap",
    name: "Wild Bootstrap",
    category: "statistics-probability",
    complexity: { time: "O(B * n)", space: "O(B * n)" },
    defaultInput: {
        xs: [1, 2, 3, 4, 5, 6, 7, 8],
        ys: [2.2, 3.7, 6.4, 7.6, 10.3, 11.8, 14.2, 15.9],
        resamples: 40,
        seed: 5,
        alpha: 0.05,
    },
    visualType: "array",
    run,
    pseudocode: [
        "fit least squares and keep the residuals e",
        "for each bootstrap replicate b",
        "draw a Rademacher weight w in {-1, +1} for every observation",
        "build the wild response y* = X beta hat + e * w",
        "refit least squares and record the slope",
        "sort the recorded slopes",
        "read the percentile interval",
        "done: report the interval",
    ],
};

export default module;
