/**
 * accelerated-failure-time.ts - Lognormal Accelerated Failure Time Fit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An accelerated failure time model says covariates stretch or shrink the
 * time axis: log T = beta0 + beta1 x + sigma z with z standard normal. When
 * every time is observed, as in this demonstration, the lognormal AFT
 * maximum-likelihood estimates of the regression coefficients are just the
 * least-squares fit of log time on x. The slope lives on the log scale, so
 * exponentiating it gives the factor by which the median lifetime multiplies
 * for a one-unit increase in x.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n observations
 *   Space: O(1) beyond the stored sample
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each observation is a point at (covariate, log time).
 *   - The fitted line is drawn as an edge between its two endpoint nodes.
 *   - Final frames compare the estimated time ratio with one.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AftInput {
    n?: number;
    beta0?: number;
    beta1?: number;
    sigma?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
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

function pointNodes(
    xs: number[],
    ys: number[],
    states: EntityState[],
    prefix = "sample",
): VisualEntity[] {
    return xs.map((x, index) => ({
        id: `${prefix}-${index}`,
        type: "node",
        label: `${index}`,
        value: [x, ys[index] ?? 0],
        state: states[index] ?? "idle",
        x,
        y: ys[index] ?? 0,
        width: 0,
        height: 0,
        metadata: { index, x, y: ys[index] ?? 0 },
    }));
}

/** The accelerated failure time generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AftInput | null) ?? {};
    const n = Math.max(
        10,
        Math.min(200, Number.isFinite(Number(task.n)) ? Math.floor(Number(task.n)) : 40),
    );
    const beta0 = typeof task.beta0 === "number" ? task.beta0 : 0.5;
    const beta1 = typeof task.beta1 === "number" ? task.beta1 : 0.8;
    const sigma = typeof task.sigma === "number" && task.sigma > 0 ? task.sigma : 0.4;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 5;
    const random = mulberry32(seed);

    const xs = Array.from({ length: n }, () => random());
    const logTimes = xs.map((x) => {
        const u1 = Math.max(1e-12, random());
        const u2 = random();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        return beta0 + beta1 * x + sigma * z;
    });
    const times = logTimes.map((value) => Math.exp(value));

    const xbar = xs.reduce((sum, value) => sum + value, 0) / n;
    const ybar = logTimes.reduce((sum, value) => sum + value, 0) / n;
    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    for (let i = 0; i < n; i += 1) {
        const dx = (xs[i] ?? 0) - xbar;
        const dy = (logTimes[i] ?? 0) - ybar;
        sxx += dx * dx;
        sxy += dx * dy;
        syy += dy * dy;
    }
    const slope = sxx === 0 ? 0 : sxy / sxx;
    const intercept = ybar - slope * xbar;
    const sse = Math.max(0, syy - slope * sxy);
    const sigmaHat = n > 2 ? Math.sqrt(sse / (n - 2)) : 0;
    const timeRatio = Math.exp(slope);
    const residuals = logTimes.map(
        (value, index) => value - (intercept + slope * (xs[index] ?? 0)),
    );

    const baseMeta = { n, beta0, beta1, sigma, seed, slope, intercept, sigmaHat, timeRatio };
    let step = 0;

    yield {
        stepNumber: step,
        entities: pointNodes(
            xs,
            xs.map(() => 0),
            xs.map(() => "idle"),
        ),
        edges: [],
        description: `Set up ${n} observations for a lognormal AFT model with a single covariate.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...baseMeta, phase: "setup" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            xs,
            xs.map(() => 0),
            xs.map(() => "active"),
        ),
        edges: [],
        description: `Draw covariate values uniformly on the unit interval from seed ${seed}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { ...baseMeta, phase: "covariates", xs },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            xs,
            logTimes,
            logTimes.map(() => "comparing"),
        ),
        edges: [],
        description: "Simulate log times as the linear predictor plus seeded normal noise.",
        codeLineNumber: 2,
        layout: "point",
        meta: { ...baseMeta, phase: "times", xs, logTimes, times },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            xs,
            logTimes,
            logTimes.map(() => "visited"),
        ),
        edges: [],
        description: `Accumulate the centered sums: Sxx ${sxx.toFixed(4)}, Sxy ${sxy.toFixed(4)}, Syy ${syy.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { ...baseMeta, phase: "sums", xbar, ybar, sxx, sxy, syy },
    };
    step += 1;

    const lineY = [intercept, intercept + slope];
    yield {
        stepNumber: step,
        entities: [
            ...pointNodes(
                xs,
                logTimes,
                logTimes.map(() => "sorted"),
            ),
            ...pointNodes([0, 1], lineY, ["pivot", "pivot"], "fit"),
        ],
        edges: [
            {
                id: "edge-fit",
                sourceId: "fit-0",
                targetId: "fit-1",
                label: slope.toFixed(3),
                state: "path",
                directed: false,
            },
        ],
        description: `Solve the normal equations: slope ${slope.toFixed(4)} and intercept ${intercept.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { ...baseMeta, phase: "fit", lineY },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...pointNodes(
                xs,
                logTimes,
                residuals.map((value) => (Math.abs(value) > sigmaHat ? "error" : "idle")),
            ),
            ...pointNodes([0, 1], lineY, ["pivot", "pivot"], "fit"),
        ],
        edges: [
            {
                id: "edge-fit",
                sourceId: "fit-0",
                targetId: "fit-1",
                label: slope.toFixed(3),
                state: "path",
                directed: false,
            },
        ],
        description: `The residual scale is ${sigmaHat.toFixed(4)}; points beyond one scale are marked.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { ...baseMeta, phase: "residuals", residuals },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            {
                id: "bar-ratio",
                type: "bar",
                label: timeRatio.toFixed(4),
                value: timeRatio,
                state: timeRatio > 1 ? "sorted" : "comparing",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { slope },
            },
            {
                id: "bar-one",
                type: "bar",
                label: "1.0000",
                value: 1,
                state: "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { reference: true },
            },
        ],
        edges: [],
        description: `Exponentiating the slope gives a time ratio of ${timeRatio.toFixed(4)} per unit of the covariate.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { ...baseMeta, phase: "ratio" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...pointNodes(
                xs,
                logTimes,
                logTimes.map(() => "path"),
            ),
            ...pointNodes([0, 1], lineY, ["pivot", "pivot"], "fit"),
        ],
        edges: [
            {
                id: "edge-fit",
                sourceId: "fit-0",
                targetId: "fit-1",
                label: slope.toFixed(3),
                state: "path",
                directed: false,
            },
        ],
        description: `Done: the fitted median lifetime multiplies by ${timeRatio.toFixed(4)} for each unit increase in the covariate.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { ...baseMeta, phase: "done", xs, logTimes, times, residuals },
    };
}

/** The accelerated failure time module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of modeling the hazard directly, an AFT model assumes the covariate speeds up or slows down the clock. On the log-time scale the relationship is a straight line, so a least-squares fit recovers the coefficients, and exponentiating the slope converts a log-scale change into a multiplicative change in lifetime.",
        invariants: [
            "The residuals of the least-squares fit sum to zero.",
            "The fitted line passes through the point of averages (xbar, ybar).",
            "The time ratio exp(slope) is positive, and it exceeds one exactly when the slope is positive.",
        ],
        correctness:
            "For a lognormal AFT model the log likelihood of log times is a normal regression likelihood with constant variance, so its maximizer in the regression coefficients solves the same normal equations as least squares. The slope is the change in expected log time per unit covariate, and since the median of a lognormal is exp of its log-scale mean, exponentiating the slope is the median time ratio. The residual mean square with n - 2 degrees of freedom estimates sigma squared.",
        complexityRationale:
            "One pass accumulates the centered sums, so the fit is O(n) time and keeps only a constant number of scalars beyond the stored sample.",
        uses: [
            "Duration models in economics",
            "Reliability testing with accelerating stress levels",
            "Clinical trials where the time scale is stretched by treatment",
        ],
        references: [
            "Kalbfleisch and Prentice, The Statistical Analysis of Failure Time Data, 2nd edition",
            "Lawless, Statistical Models and Methods for Lifetime Data",
            "Cox and Oakes, Analysis of Survival Data",
        ],
        workedExample:
            "With ten observations whose centered sums are Sxx = 2.0 and Sxy = 1.6, the slope is 0.8 and the time ratio is exp(0.8) = 2.23. A unit increase in the covariate therefore more than doubles the median lifetime, and the residuals estimate sigma.",
    },
    id: "accelerated-failure-time",
    name: "Accelerated Failure Time",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { n: 40, beta0: 0.5, beta1: 0.8, sigma: 0.4, seed: 5 },
    visualType: "point",
    run,
    pseudocode: [
        "read the sample size, the true coefficients, and the noise scale",
        "draw the covariate values from the seeded generator",
        "simulate log times as the linear predictor plus noise",
        "accumulate the centered sums Sxx, Sxy, and Syy",
        "solve the normal equations for the slope and intercept",
        "estimate the residual scale from the remaining sum of squares",
        "exponentiate the slope into a median time ratio",
        "done: report the fitted AFT model",
    ],
};

export default module;
