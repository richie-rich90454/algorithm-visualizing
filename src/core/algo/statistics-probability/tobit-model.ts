/**
 * tobit-model.ts - Tobit Regression by Expectation-Maximization
 *
 * A latent line y* = b0 + b1 x + noise is observed only above zero; smaller
 * values are recorded as a censoring floor. The E-step replaces each censored
 * observation by its conditional expectation given that it fell below the
 * floor, the M-step refits the line and the variance by least squares, and the
 * censored normal log-likelihood tracks progress.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

function erf(x: number): number {
    const sign = x >= 0 ? 1 : -1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

function normalCdf(z: number): number {
    return 0.5 * (1 + erf(z / Math.SQRT2));
}

function normalPdf(z: number): number {
    return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

function ols(xs: number[], zs: number[]): { intercept: number; slope: number } {
    const n = Math.max(1, xs.length);
    let meanX = 0;
    let meanZ = 0;
    for (let index = 0; index < xs.length; index += 1) {
        meanX += (xs[index] ?? 0) / n;
        meanZ += (zs[index] ?? 0) / n;
    }
    let sxx = 0;
    let sxz = 0;
    for (let index = 0; index < xs.length; index += 1) {
        const dx = (xs[index] ?? 0) - meanX;
        sxx += dx * dx;
        sxz += dx * ((zs[index] ?? 0) - meanZ);
    }
    const slope = sxx > 1e-12 ? sxz / sxx : 0;
    return { intercept: meanZ - slope * meanX, slope };
}

function censoredLogLikelihood(
    data: Point[],
    intercept: number,
    slope: number,
    sigma: number,
): number {
    let total = 0;
    for (const [x, y] of data) {
        const mean = intercept + slope * x;
        if (y <= 0) {
            total += Math.log(Math.max(1e-12, normalCdf(-mean / sigma)));
        } else {
            total += Math.log(normalPdf((y - mean) / sigma)) - Math.log(sigma);
        }
    }
    return total;
}

function makeEntities(
    data: Point[],
    intercept: number,
    slope: number,
): VisualEntity[] {
    const entities: VisualEntity[] = data.map(([x, y], index) => ({
        id: `point-${index}`,
        type: "node" as const,
        label: `${x},${y}`,
        value: [x, y],
        state: (y > 0 ? "sorted" : "unvisited") as EntityState,
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index, x, y, censored: y <= 0 },
    }));
    const xs = data.map((point) => point[0]);
    const minX = xs.length > 0 ? Math.min(...xs) : 0;
    const maxX = xs.length > 0 ? Math.max(...xs) : 1;
    entities.push({
        id: "fit-start",
        type: "node",
        label: "line",
        value: [minX, intercept + slope * minX],
        state: "pivot",
        x: minX,
        y: intercept + slope * minX,
        width: 0,
        height: 0,
        metadata: { line: true, end: 0 },
    });
    entities.push({
        id: "fit-end",
        type: "node",
        label: "line",
        value: [maxX, intercept + slope * maxX],
        state: "pivot",
        x: maxX,
        y: intercept + slope * maxX,
        width: 0,
        height: 0,
        metadata: { line: true, end: 1 },
    });
    return entities;
}

const fitEdge: VisualEdge = {
    id: "fit-line",
    sourceId: "fit-start",
    targetId: "fit-end",
    label: "y = b0 + b1 x",
    state: "path",
    directed: false,
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { data?: Point[]; iterations?: number } | null) ?? {};
    const data: Point[] = task.data ?? [
        [-2, 0],
        [-1, 0],
        [0, 0.5],
        [1, 1.7],
        [2, 2.5],
        [3, 3.2],
    ];
    const iterations = Math.max(
        1,
        Math.floor(typeof task.iterations === "number" ? task.iterations : 10),
    );
    const xs = data.map((point) => point[0]);
    const ys = data.map((point) => point[1]);
    const meanY = ys.reduce((sum, value) => sum + value, 0) / Math.max(1, ys.length);
    const varY =
        ys.reduce((sum, value) => sum + (value - meanY) ** 2, 0) / Math.max(1, ys.length);
    let intercept = meanY;
    let slope = 0;
    let sigma = Math.max(0.1, Math.sqrt(varY));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(data, intercept, slope),
        edges: [fitEdge],
        description: `Tobit model on ${data.length} observations with ${data.filter(([, y]) => y <= 0).length} censored at zero.`,
        codeLineNumber: 0,
        layout: "point",
        meta: {
            iteration: 0,
            intercept: Number(intercept.toFixed(6)),
            slope: Number(slope.toFixed(6)),
            sigma: Number(sigma.toFixed(6)),
            logLikelihood: Number(
                censoredLogLikelihood(data, intercept, slope, sigma).toFixed(6),
            ),
        },
    };
    step += 1;

    let logLik = censoredLogLikelihood(data, intercept, slope, sigma);
    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const sigmaOld = sigma;
        const imputed: number[] = [];
        const factors: number[] = [];
        for (const [x, y] of data) {
            const mean = intercept + slope * x;
            if (y <= 0) {
                const u = -mean / sigma;
                const phi = normalPdf(u);
                const cdf = Math.max(1e-12, normalCdf(u));
                const lambda = phi / cdf;
                imputed.push(mean - sigma * lambda);
                factors.push(Math.max(1e-12, 1 - u * lambda - lambda * lambda));
            } else {
                imputed.push(y);
                factors.push(0);
            }
        }
        yield {
            stepNumber: step,
            entities: makeEntities(data, intercept, slope),
            edges: [fitEdge],
            description: `Iteration ${iteration}: imputed ${data.filter(([, y]) => y <= 0).length} censored values from their truncated normal expectation.`,
            codeLineNumber: 1,
            layout: "point",
            meta: {
                iteration,
                imputed: imputed.map((value) => Number(value.toFixed(6))),
                sigma: Number(sigma.toFixed(6)),
            },
        };
        step += 1;

        const fit = ols(xs, imputed);
        intercept = fit.intercept;
        slope = fit.slope;
        yield {
            stepNumber: step,
            entities: makeEntities(data, intercept, slope),
            edges: [fitEdge],
            description: `Refit line y = ${intercept.toFixed(3)} + ${slope.toFixed(3)} x on the imputed data.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                iteration,
                intercept: Number(intercept.toFixed(6)),
                slope: Number(slope.toFixed(6)),
                sigma: Number(sigma.toFixed(6)),
            },
        };
        step += 1;

        let sumSquares = 0;
        for (let index = 0; index < data.length; index += 1) {
            const [x, y] = data[index] ?? [0, 0];
            const mean = intercept + slope * x;
            if (y <= 0) {
                const zhat = imputed[index] ?? 0;
                sumSquares +=
                    sigmaOld * sigmaOld * (factors[index] ?? 0) + (zhat - mean) ** 2;
            } else {
                sumSquares += (y - mean) ** 2;
            }
        }
        sigma = Math.sqrt(Math.max(1e-8, sumSquares / Math.max(1, data.length)));
        yield {
            stepNumber: step,
            entities: makeEntities(data, intercept, slope),
            edges: [fitEdge],
            description: `Residual variance updated to sigma = ${sigma.toFixed(4)} including the censored uncertainty.`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                iteration,
                intercept: Number(intercept.toFixed(6)),
                slope: Number(slope.toFixed(6)),
                sigma: Number(sigma.toFixed(6)),
            },
        };
        step += 1;

        logLik = censoredLogLikelihood(data, intercept, slope, sigma);
        yield {
            stepNumber: step,
            entities: makeEntities(data, intercept, slope),
            edges: [fitEdge],
            description: `Censored normal log-likelihood is now ${logLik.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: {
                iteration,
                intercept: Number(intercept.toFixed(6)),
                slope: Number(slope.toFixed(6)),
                sigma: Number(sigma.toFixed(6)),
                logLikelihood: Number(logLik.toFixed(6)),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(data, intercept, slope),
        edges: [fitEdge],
        description: `Fitted y = ${intercept.toFixed(3)} + ${slope.toFixed(3)} x with sigma ${sigma.toFixed(3)} and log-likelihood ${logLik.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            intercept: Number(intercept.toFixed(6)),
            slope: Number(slope.toFixed(6)),
            sigma: Number(sigma.toFixed(6)),
            logLikelihood: Number(logLik.toFixed(6)),
        },
    };
}

/** The Tobit module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Sometimes a sensor cannot report below a floor, so we see a pile of exact zeros instead of the true small values. Throwing those rows away biases the line, and treating the zeros as real measurements biases it the other way. Tobit keeps them but treats each zero as evidence that the latent value was somewhere below the floor, and it fills in a sensible guess for that hidden value.",
        invariants: [
            "Censored rows contribute their truncated normal conditional mean, never the raw floor.",
            "The imputed value plus sigma times the inverse Mills ratio equals the fitted mean.",
            "The variance includes both the residual term and the uncertainty of the imputation.",
        ],
        correctness:
            "The observed-data likelihood is exactly the product of normal densities for uncensored rows and normal tail probabilities for censored rows. Expectation-maximization replaces the missing latent values by their conditional expectations, which makes the expected complete-data log-likelihood a lower bound on the observed one. Maximizing that bound in closed form with least squares can only increase the observed likelihood, so the iteration converges to a stationary point.",
        complexityRationale:
            "Each iteration computes one truncated normal moment per censored row and solves a two-parameter least-squares system, so time is O(iterations * n). The data and the imputed arrays need O(n) space.",
        uses: [
            "Modeling spending, wages, or demand with a floor at zero",
            "Sensor readings with a detection limit",
            "Econometric estimation with censored outcomes",
        ],
        references: [
            "Tobin, Estimation of Relationships for Limited Dependent Variables, 1958",
            "Amemiya, Tobit Models: A Survey, 1984",
            "Dempster, Laird, and Rubin, Maximum Likelihood from Incomplete Data via EM, 1977",
        ],
        workedExample:
            "With points around y = 1 + 0.8x and two of them censored at zero, the first imputation places the censored values slightly below zero using the normal tail mean. The least-squares refit raises the intercept toward the true line, the variance shrinks, and the log-likelihood rises until the imputations and the line agree.",
    },
    id: "tobit-model",
    name: "Tobit Model",
    category: "statistics-probability",
    complexity: { time: "O(iterations * n)", space: "O(n)" },
    defaultInput: {
        data: [
            [-2, 0],
            [-1, 0],
            [0, 0.5],
            [1, 1.7],
            [2, 2.5],
            [3, 3.2],
        ],
        iterations: 10,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the intercept, slope, and standard deviation",
        "for each iteration impute the expected latent value of every censored observation",
        "refit the intercept and slope on the imputed data",
        "recompute the residual variance including the censored uncertainty",
        "recompute the censored normal log-likelihood",
        "done: report the fitted line and log-likelihood",
    ],
};

export default module;
