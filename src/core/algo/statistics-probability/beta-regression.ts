/**
 * beta-regression.ts - Beta Regression by Gradient Ascent
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Beta regression models a response that lives strictly between zero and one,
 * such as a proportion or a rate. The mean is linked to the predictors through
 * a logit, mu = logistic(X beta), and the spread is governed by a precision
 * parameter phi: the response has a Beta(a, b) law with a = mu phi and
 * b = (1 - mu) phi. The coefficients are found by ascending the Beta
 * log-likelihood, which needs the log-gamma and digamma functions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I * n) for I iterations over n observations
 *   Space: O(n) for the fitted means and per-observation terms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars per observation: the observed proportion and the fitted mean.
 *   - Fitted bars are active while the gradient step runs and sorted when done.
 *   - The frame metadata carries the coefficients, precision, and log-likelihood.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LANCZOS = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
];

/** Lanczos approximation of log-gamma. */
function lgamma(z: number): number {
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    const shifted = z - 1;
    let sum = LANCZOS[0]!;
    for (let i = 1; i < LANCZOS.length; i += 1) sum += LANCZOS[i]! / (shifted + i);
    const t = shifted + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(sum);
}

/** Digamma by recurrence into the asymptotic expansion. */
function digamma(x: number): number {
    let result = 0;
    let value = x;
    while (value < 6) {
        result -= 1 / value;
        value += 1;
    }
    const inv = 1 / value;
    const inv2 = inv * inv;
    return (
        result +
        Math.log(value) -
        0.5 * inv -
        inv2 * (1 / 12 - inv2 * (1 / 120 - inv2 * (1 / 252 - inv2 * (1 / 240 - inv2 / 132))))
    );
}

function sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
}

function makeBars(
    xs: number[],
    ys: number[],
    mus: number[],
    active: boolean,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < xs.length; i += 1) {
        entities.push({
            id: `obs-${i}`,
            type: "bar" as const,
            label: `y ${ys[i]!.toFixed(2)}`,
            value: ys[i]!,
            state: "idle" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: Math.max(4, ys[i]! * 80),
            metadata: { index: i, kind: "observed", x: xs[i]! },
        });
        const state: EntityState = done ? "sorted" : active ? "active" : "idle";
        entities.push({
            id: `fit-${i}`,
            type: "bar" as const,
            label: `mu ${mus[i]!.toFixed(2)}`,
            value: mus[i]!,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: Math.max(4, mus[i]! * 80),
            metadata: { index: i, kind: "fitted", x: xs[i]! },
        });
    }
    return entities;
}

/** The beta regression generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            xs?: number[];
            ys?: number[];
            precision?: number;
            learningRate?: number;
            iterations?: number;
        } | null) ?? {};
    const rawXs: number[] = task.xs ?? [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
    const rawYs: number[] = task.ys ?? [0.18, 0.22, 0.3, 0.38, 0.42, 0.55, 0.62, 0.7, 0.78];
    const phi = typeof task.precision === "number" && task.precision > 0 ? task.precision : 8;
    const lr =
        typeof task.learningRate === "number" &&
        Number.isFinite(task.learningRate) &&
        task.learningRate > 0
            ? task.learningRate
            : 1;
    const iterations =
        typeof task.iterations === "number" && task.iterations >= 1
            ? Math.min(500, Math.floor(task.iterations))
            : 40;
    const n = Math.min(rawXs.length, rawYs.length, 200);
    const xs = rawXs.slice(0, n);
    const ys = rawYs.slice(0, n);

    const meanAt = (b0: number, b1: number): number[] => xs.map((x) => sigmoid(b0 + b1 * x));
    const logLikelihood = (mus: number[]): number => {
        let total = 0;
        for (let i = 0; i < n; i += 1) {
            const mu = Math.min(1 - 1e-9, Math.max(1e-9, mus[i]!));
            const y = Math.min(1 - 1e-9, Math.max(1e-9, ys[i]!));
            const a = mu * phi;
            const b = (1 - mu) * phi;
            total +=
                lgamma(phi) -
                lgamma(a) -
                lgamma(b) +
                (a - 1) * Math.log(y) +
                (b - 1) * Math.log(1 - y);
        }
        return total;
    };

    let b0 = 0;
    let b1 = 0;
    let mus = meanAt(b0, b1);
    let loglik = logLikelihood(mus);
    let gradient: [number, number] = [0, 0];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(xs, ys, mus, false, false),
        edges: [],
        description: `Read ${n} proportions in (0, 1) with one predictor; precision phi = ${phi}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, phi, intercept: b0, slope: b1, loglik, mus, gradient },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(xs, ys, mus, false, false),
        edges: [],
        description: `Initialize intercept ${b0}, slope ${b1}, and precision ${phi}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, phi, intercept: b0, slope: b1, loglik, mus, gradient },
    };
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(xs, ys, mus, false, false),
            edges: [],
            description: `Iteration ${iteration}: recompute the fitted means.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n, phi, iteration, intercept: b0, slope: b1, loglik, mus, gradient },
        };
        step += 1;

        mus = meanAt(b0, b1);
        yield {
            stepNumber: step,
            entities: makeBars(xs, ys, mus, false, false),
            edges: [],
            description: `Mean mu = logistic(${b0.toFixed(3)} + ${b1.toFixed(3)} x) for each observation.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, phi, iteration, intercept: b0, slope: b1, loglik, mus, gradient },
        };
        step += 1;

        loglik = logLikelihood(mus);
        yield {
            stepNumber: step,
            entities: makeBars(xs, ys, mus, false, false),
            edges: [],
            description: `Beta log-likelihood = ${loglik.toFixed(4)} using log-gamma terms.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, phi, iteration, intercept: b0, slope: b1, loglik, mus, gradient },
        };
        step += 1;

        let g0 = 0;
        let g1 = 0;
        for (let i = 0; i < n; i += 1) {
            const mu = Math.min(1 - 1e-9, Math.max(1e-9, mus[i]!));
            const y = Math.min(1 - 1e-9, Math.max(1e-9, ys[i]!));
            const a = mu * phi;
            const b = (1 - mu) * phi;
            const dMu = phi * (digamma(b) - digamma(a) + Math.log(y) - Math.log(1 - y));
            const chain = dMu * mu * (1 - mu);
            g0 += chain;
            g1 += chain * xs[i]!;
        }
        gradient = n > 0 ? [g0 / n, g1 / n] : [0, 0];
        yield {
            stepNumber: step,
            entities: makeBars(xs, ys, mus, true, false),
            edges: [],
            description: `Average gradient: intercept ${gradient[0].toFixed(4)}, slope ${gradient[1].toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { n, phi, iteration, intercept: b0, slope: b1, loglik, mus, gradient },
        };
        step += 1;

        let accepted = lr;
        while (accepted > 1e-4) {
            const candidate = meanAt(b0 + accepted * gradient[0], b1 + accepted * gradient[1]);
            if (logLikelihood(candidate) >= loglik) break;
            accepted /= 2;
        }
        b0 += accepted * gradient[0];
        b1 += accepted * gradient[1];
        yield {
            stepNumber: step,
            entities: makeBars(xs, ys, mus, false, false),
            edges: [],
            description: `Update: intercept ${b0.toFixed(4)}, slope ${b1.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { n, phi, iteration, intercept: b0, slope: b1, loglik, mus, gradient },
        };
        step += 1;

        const updated = meanAt(b0, b1);
        const updatedLoglik = logLikelihood(updated);
        yield {
            stepNumber: step,
            entities: makeBars(xs, ys, updated, false, false),
            edges: [],
            description: `Log-likelihood after the step: ${updatedLoglik.toFixed(4)} (was ${loglik.toFixed(4)}).`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                n,
                phi,
                iteration,
                intercept: b0,
                slope: b1,
                loglik: updatedLoglik,
                mus: updated,
                gradient,
            },
        };
        step += 1;
        loglik = updatedLoglik;
    }

    const finalMus = meanAt(b0, b1);
    yield {
        stepNumber: step,
        entities: makeBars(xs, ys, finalMus, false, true),
        edges: [],
        description: `Done: intercept ${b0.toFixed(4)}, slope ${b1.toFixed(4)}, precision ${phi}, log-likelihood ${loglik.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, phi, intercept: b0, slope: b1, loglik, mus: finalMus, gradient, final: true },
    };
}

/** The beta regression module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordinary regression assumes an unbounded response with constant noise. A proportion cannot leave (0, 1) and its spread shrinks near the edges, so beta regression models the mean through a logit link and lets a Beta distribution with precision phi describe the noise. Fitting means climbing the Beta likelihood in the intercept and slope.",
        invariants: [
            "Every fitted mean lies strictly between zero and one because it is a logistic value.",
            "The Beta shape parameters are a = mu phi and b = (1 - mu) phi, both positive.",
            "Each gradient step increases the log-likelihood for a small enough learning rate.",
        ],
        correctness:
            "The log-likelihood is the sum of Beta log-densities expressed through the mean and precision. Its derivative with respect to the mean uses the digamma difference psi(b) - psi(a) plus the log-odds of the observation, and the chain rule through the logistic link gives the gradient in the coefficients. Ascending this gradient converges to a stationary point of the likelihood.",
        complexityRationale:
            "Each iteration evaluates the mean, the log-likelihood, and the gradient at all n observations, and every evaluation is a constant amount of special-function work per point. Storing the means and the two-bar-per-point frame layout uses O(n) space.",
        uses: [
            "Modeling rates, proportions, and concentrations in ecology and economics",
            "Regression on bounded scores such as fractions of a budget",
            "Any response with heteroscedasticity that vanishes at the boundaries",
        ],
        references: [
            "Ferrari and Cribari-Neto, Beta Regression for modeling Rates and Proportions, 2004",
            "Abramowitz and Stegun, Handbook of Mathematical Functions, Chapter 6",
        ],
        workedExample:
            "With responses 0.18, 0.42, and 0.78 at predictors -2, 0, and 2, the initial means are all 0.5. The positive log-odds gradient pushes the slope up, so after a few steps the fitted means move toward 0.2 at the left and 0.8 at the right while staying inside (0, 1).",
    },
    id: "beta-regression",
    name: "Beta Regression",
    category: "statistics-probability",
    complexity: { time: "O(I * n)", space: "O(n)" },
    defaultInput: {
        xs: [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2],
        ys: [0.18, 0.22, 0.3, 0.38, 0.42, 0.55, 0.62, 0.7, 0.78],
        precision: 8,
        learningRate: 1,
        iterations: 40,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read responses y in (0, 1) and predictor x",
        "initialize the intercept, slope, and precision phi",
        "for each iteration",
        "  evaluate the Beta log-likelihood with log-gamma and digamma",
        "  move the intercept and slope along the average gradient",
        "  recompute the log-likelihood after the step",
        "report the fitted coefficients, precision, and mean curve",
    ],
};

export default module;
