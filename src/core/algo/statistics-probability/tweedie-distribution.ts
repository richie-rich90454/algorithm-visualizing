/**
 * tweedie-distribution.ts - Tweedie Compound Poisson-Gamma Distribution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Tweedie family with power p between one and two is exactly a compound
 * Poisson-gamma process: a Poisson number of claims arrive, each claim is
 * gamma distributed, and the total is their sum. It has a point mass at zero
 * (no claims) plus a continuous density for positive totals. The density is a
 * series over the number of claims:
 *
 *     f(y) = exp(-lambda) * sum over k >= 1 of
 *            lambda^k / k! * y^(k alpha - 1) exp(-y / gamma)
 *            / (gamma^(k alpha) Gamma(k alpha)),
 *
 * with lambda = mu^(2-p) / (phi (2-p)), alpha = (2-p)/(p-1), and
 * gamma = phi (p-1) mu^(p-1). Its mean is mu and its variance is phi mu^p.
 * The family is the backbone of insurance claim modeling and generalized
 * linear models with a Tweedie loss.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(grid * terms) for the truncated series
 *   Space: O(grid)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are the density on a grid from zero to ten standard deviations.
 *   - Frames show the partial series as claim counts are added, then the
 *     final curve and its moments.
 *   - meta carries the grid, the density, and the parameters for independent
 *     numerical integration.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LANCZOS = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** Lanczos approximation of log Gamma(z) for z > 0. */
function logGamma(z: number): number {
    if (z < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
    }
    const shifted = z - 1;
    let x = LANCZOS[0] ?? 0;
    for (let i = 1; i < LANCZOS.length; i += 1) {
        x += (LANCZOS[i] ?? 0) / (shifted + i);
    }
    const t = shifted + LANCZOS.length - 1.5;
    return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

/** One term of the compound Poisson-gamma series at y > 0. */
function seriesTerm(y: number, k: number, lambda: number, alpha: number, gamma: number): number {
    const logTerm =
        -lambda +
        k * Math.log(lambda) -
        logGamma(k + 1) +
        (k * alpha - 1) * Math.log(y) -
        y / gamma -
        k * alpha * Math.log(gamma) -
        logGamma(k * alpha);
    return Math.exp(logTerm);
}

/** Trapezoid integral of y^power times the density over the grid. */
function integrate(grid: number[], density: number[], power: number): number {
    let sum = 0;
    for (let index = 0; index + 1 < grid.length; index += 1) {
        const y0 = grid[index] ?? 0;
        const y1 = grid[index + 1] ?? 0;
        const f0 = (density[index] ?? 0) * Math.pow(y0, power);
        const f1 = (density[index + 1] ?? 0) * Math.pow(y1, power);
        sum += ((y1 - y0) * (f0 + f1)) / 2;
    }
    return sum;
}

/** Bars for the density grid. */
function makeBars(grid: number[], density: number[], done: boolean, active: number): VisualEntity[] {
    return grid.map((y, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === active) {
            state = "comparing";
        }
        return {
            id: `bin-${index}`,
            type: "bar",
            label: density[index]?.toFixed(4) ?? "0",
            value: density[index] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, y },
        };
    });
}

/** The Tweedie generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { mu?: number; phi?: number; p?: number; grid?: number } | null) ?? {};
    const mu = Math.max(0.01, Number(task.mu ?? 2) || 2);
    const phi = Math.max(0.01, Number(task.phi ?? 0.8) || 0.8);
    const p = Math.min(1.99, Math.max(1.01, Number(task.p ?? 1.5) || 1.5));
    const gridSize = Math.max(16, Math.min(128, Math.floor(Number(task.grid ?? 64)) || 64));

    const variance = phi * Math.pow(mu, p);
    const upper = mu + 10 * Math.sqrt(variance);
    const grid = Array.from({ length: gridSize }, (_unused, index) => (upper * index) / (gridSize - 1));

    let step = 0;
    const frame = (
        description: string,
        line: number,
        density: number[],
        active: number,
        done: boolean,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(grid, density, done, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { mu, phi, p, grid: grid.slice(), density: density.slice(), ...extra },
    });

    let density = new Array<number>(gridSize).fill(0);
    yield frame(`Read mean ${mu}, dispersion ${phi}, and power ${p} between one and two.`, 0, density, -1, false);
    step += 1;

    const lambda = Math.pow(mu, 2 - p) / (phi * (2 - p));
    yield frame(`Poisson rate lambda = ${lambda.toFixed(4)}.`, 1, density, -1, false, { lambda });
    step += 1;

    const alpha = (2 - p) / (p - 1);
    const gamma = phi * (p - 1) * Math.pow(mu, p - 1);
    yield frame(`Gamma shape ${alpha.toFixed(4)} and scale ${gamma.toFixed(4)}.`, 2, density, -1, false, { lambda, alpha, gamma });
    step += 1;

    density = density.map((_value, index) => (index === 0 ? Math.exp(-lambda) : 0));
    yield frame(`The zero mass, no claims at all, is exp(-lambda) = ${Math.exp(-lambda).toFixed(4)}.`, 3, density, 0, false, {
        lambda,
        alpha,
        gamma,
    });
    step += 1;

    yield frame(`Begin adding the k-claim terms to every positive grid point.`, 4, density, -1, false, {
        lambda,
        alpha,
        gamma,
    });
    step += 1;

    const displayAt = new Set([1, 2, 3, 5, 10, 20, 40, 80, 160]);
    let lastTerm = 0;
    let usedTerms = 0;
    for (let k = 1; k <= 200; k += 1) {
        let maxTerm = 0;
        density = density.map((value, index) => {
            const y = grid[index] ?? 0;
            if (y <= 0) {
                return value;
            }
            const term = seriesTerm(y, k, lambda, alpha, gamma);
            maxTerm = Math.max(maxTerm, term);
            return value + term;
        });
        lastTerm = maxTerm;
        usedTerms = k;
        if (displayAt.has(k)) {
            yield frame(`Added the ${k}-claim term; largest contribution is ${maxTerm.toExponential(2)}.`, 5, density, k, false, {
                lambda,
                alpha,
                gamma,
                k,
            });
            step += 1;
        }
        if (k > 1 && maxTerm < 1e-14) {
            break;
        }
    }
    yield frame(`Stopped after ${usedTerms} terms; the last contribution was ${lastTerm.toExponential(2)}.`, 6, density, -1, false, {
        lambda,
        alpha,
        gamma,
        terms: usedTerms,
    });
    step += 1;

    const mean = integrate(grid, density, 1);
    const secondMoment = integrate(grid, density, 2);
    const varianceEstimate = secondMoment - mean * mean;
    yield frame(
        `Numerical moments: mean ${mean.toFixed(4)} and variance ${varianceEstimate.toFixed(4)}.`,
        7,
        density,
        -1,
        false,
        { lambda, alpha, gamma, terms: usedTerms, mean, variance: varianceEstimate, theoreticalVariance: variance },
    );
    step += 1;

    yield frame(
        `Done: Tweedie density with mean ${mean.toFixed(4)} and variance ${varianceEstimate.toFixed(4)}.`,
        8,
        density,
        -1,
        true,
        {
            lambda,
            alpha,
            gamma,
            terms: usedTerms,
            mean,
            variance: varianceEstimate,
            theoreticalVariance: variance,
            grid: grid.slice(),
            density: density.slice(),
            done: true,
        },
    );
}

/** The Tweedie distribution module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine an insurance portfolio: many policies file no claim at all, and the policies that do file can produce a range of positive totals. A Poisson count of claims combined with a gamma size per claim gives exactly that shape, with a spike at zero and a long right tail. The power parameter p controls how the variance grows with the mean, which is why the same family serves as a loss function for heavy-tailed regression.",
        invariants: [
            "The point mass at zero is exp(-lambda), the probability of no claims.",
            "For 1 < p < 2 the density is positive only on the nonnegative line.",
            "The mean is mu and the variance is phi times mu to the power p.",
            "Each k-claim term is a gamma density scaled by the Poisson weight for k claims.",
        ],
        correctness:
            "Conditioning on the number of claims N = k, the total is a sum of k gamma variables, which is gamma with shape k alpha and scale gamma. Averaging those conditional densities with the Poisson weights gives the series above. The moments follow from the compound structure: the mean is lambda alpha gamma, which simplifies to mu, and the variance is lambda alpha gamma squared times one plus alpha, which simplifies to phi mu to the p.",
        complexityRationale:
            "Evaluating the truncated series costs one gamma-function evaluation per term at each of the grid points, so the time is O(grid * terms) and the memory is one density array of size grid.",
        uses: [
            "Insurance claim-cost modeling and premium rating",
            "Tweedie generalized linear models for zero-inflated positive data",
            "Heavy-tailed regression as a loss in gradient boosting",
        ],
        references: [
            "Tweedie, An Index Which Distinguishes Between Some Important Exponential Families, 1984",
            "Jorgensen, The Theory of Dispersion Models, Chapman and Hall 1997",
            "Dunn and Smyth, Series Evaluation of Tweedie Exponential Dispersion Model Densities, Statistics and Computing 2005",
        ],
        workedExample:
            "With mean two, dispersion 0.8, and power 1.5, the Poisson rate is about 3.54 and the gamma shape is one with scale about 0.57. The zero mass is therefore about 2.9 percent. Adding the one-claim, two-claim, and higher terms builds a right-skewed curve whose numerical mean returns to two and whose variance returns to about 2.26.",
    },
    id: "tweedie-distribution",
    name: "Tweedie Distribution",
    category: "statistics-probability",
    complexity: { time: "O(grid * terms)", space: "O(grid)" },
    defaultInput: { mu: 2, phi: 0.8, p: 1.5, grid: 64 },
    visualType: "array",
    run,
    pseudocode: [
        "read mean mu, dispersion phi, and power p between one and two",
        "compute the Poisson rate lambda from mu, phi, and p",
        "compute the gamma shape alpha and scale gamma",
        "initialize the density grid: the zero mass is exp(-lambda)",
        "for each claim count k from one upward",
        "add the k-claim compound term to every grid value",
        "stop when the added mass is negligible",
        "compute the numerical mean and variance",
        "done: report the density curve, mean, and variance",
    ],
};

export default module;
