/**
 * probit-regression.ts - Probit Regression by Iteratively Reweighted Least Squares
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Probit regression models a binary outcome with the standard normal CDF,
 * P(y = 1) = Phi(w0 + w1 x). Unlike the logistic link, the probit link comes
 * from a latent Gaussian variable: an unobserved score z = w0 + w1 x + noise
 * crosses zero to produce a one. The log likelihood is concave, so Newton's
 * method with the expected Hessian (Fisher scoring) converges quickly. Each
 * Newton step solves a weighted two-by-two linear system, which is exactly the
 * iteratively reweighted least squares update.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n) for n observations
 *   Space: O(iterations * n) for the recorded frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each observation is a node at its feature value and current fitted
 *     probability; the decision boundary at p = 0.5 is a highlighted node.
 *   - Meta carries the weights, gradient, information matrix, Newton step,
 *     and log likelihood for every frame.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SQRT_2PI = Math.sqrt(2 * Math.PI);

/** Standard normal density. */
function normalPdf(z: number): number {
    return Math.exp(-0.5 * z * z) / SQRT_2PI;
}

/** Standard normal CDF via the Abramowitz and Stegun erf approximation. */
function normalCdf(z: number): number {
    const x = z / Math.SQRT2;
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    const erf = sign * (1 - poly * Math.exp(-ax * ax));
    return 0.5 * (1 + erf);
}

function clampProbability(value: number): number {
    return Math.min(1 - 1e-12, Math.max(1e-12, value));
}

/** Nodes for the observations plus the current decision boundary. */
function snapshot(
    xs: number[],
    probabilities: number[],
    boundary: number,
    active: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = xs.map((x, index) => ({
        id: `data-${index}`,
        type: "node" as const,
        label: `p=${(probabilities[index] ?? 0).toFixed(3)}`,
        value: probabilities[index] ?? 0,
        state: (active ? "comparing" : "visited") as EntityState,
        x,
        y: probabilities[index] ?? 0,
        width: 0,
        height: 0,
        metadata: { x, p: probabilities[index] ?? 0, index },
    }));
    if (Number.isFinite(boundary)) {
        entities.push({
            id: "boundary",
            type: "node",
            label: `p=0.5 at x=${boundary.toFixed(3)}`,
            value: boundary,
            state: "highlight",
            x: boundary,
            y: 0.5,
            width: 0,
            height: 0,
            metadata: { boundary },
        });
    }
    return entities;
}

/** The probit regression generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            xs?: number[];
            ys?: number[];
            steps?: number;
            tolerance?: number;
        } | null) ?? {};
    const xs =
        Array.isArray(task.xs) && task.xs.length > 0
            ? task.xs.map(Number).filter(Number.isFinite)
            : [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
    const ys =
        Array.isArray(task.ys) && task.ys.length === xs.length
            ? task.ys.map((value) => (Number(value) > 0.5 ? 1 : 0))
            : [0, 0, 0, 1, 0, 1, 0, 1, 1];
    const maxSteps = Math.min(12, Math.max(1, Math.floor(Number(task.steps ?? 6)) || 6));
    const tolerance = Number.isFinite(Number(task.tolerance))
        ? Math.max(1e-12, Number(task.tolerance))
        : 1e-6;

    let w0 = 0;
    let w1 = 0;
    let converged = false;
    let step = 0;

    const logLikelihood = (): number => {
        let total = 0;
        xs.forEach((x, index) => {
            const p = clampProbability(normalCdf(w0 + w1 * x));
            total += (ys[index] ?? 0) === 1 ? Math.log(p) : Math.log(1 - p);
        });
        return total;
    };

    const probabilities = (): number[] => xs.map((x) => clampProbability(normalCdf(w0 + w1 * x)));

    yield {
        stepNumber: step,
        entities: snapshot(xs, probabilities(), Number.NaN, false),
        edges: [],
        description: `Initialize the probit weights to zero, so every observation starts at p = 0.5.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { w0, w1, logLik: logLikelihood(), iteration: 0 },
    };
    step += 1;

    for (let iteration = 1; iteration <= maxSteps; iteration += 1) {
        const currentP = probabilities();

        yield {
            stepNumber: step,
            entities: snapshot(xs, currentP, w1 === 0 ? Number.NaN : -w0 / w1, true),
            edges: [],
            description: `Newton iteration ${iteration}: begin with the current weights w0 = ${w0.toFixed(4)}, w1 = ${w1.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { w0, w1, logLik: logLikelihood(), iteration },
        };
        step += 1;

        const eta = xs.map((x) => w0 + w1 * x);
        const p = eta.map((value) => clampProbability(normalCdf(value)));
        const phi = eta.map((value) => normalPdf(value));

        yield {
            stepNumber: step,
            entities: snapshot(xs, p, w1 === 0 ? Number.NaN : -w0 / w1, true),
            edges: [],
            description: `Form the linear predictor and the fitted probabilities p = Phi(eta).`,
            codeLineNumber: 2,
            layout: "point",
            meta: { w0, w1, eta: [...eta], p: [...p], logLik: logLikelihood(), iteration },
        };
        step += 1;

        const weights = p.map((value, index) => {
            const density = phi[index] ?? 0;
            return (density * density) / (value * (1 - value));
        });

        yield {
            stepNumber: step,
            entities: snapshot(xs, p, w1 === 0 ? Number.NaN : -w0 / w1, true),
            edges: [],
            description: `Set the working weights s = phi(eta)^2 / (p (1 - p)) for each observation.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { w0, w1, p: [...p], weights: [...weights], logLik: logLikelihood(), iteration },
        };
        step += 1;

        let g0 = 0;
        let g1 = 0;
        const scores: number[] = [];
        xs.forEach((x, index) => {
            const pi = p[index] ?? 0.5;
            const density = phi[index] ?? 0;
            const score = ((ys[index] ?? 0) - pi) * (density / (pi * (1 - pi)));
            scores.push(score);
            g0 += score;
            g1 += score * x;
        });

        yield {
            stepNumber: step,
            entities: snapshot(xs, p, w1 === 0 ? Number.NaN : -w0 / w1, true),
            edges: [],
            description: `Accumulate the gradient g = (${g0.toFixed(4)}, ${g1.toFixed(4)}) of the log likelihood.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { w0, w1, p: [...p], scores, g0, g1, logLik: logLikelihood(), iteration },
        };
        step += 1;

        let h00 = 0;
        let h01 = 0;
        let h11 = 0;
        xs.forEach((x, index) => {
            const s = weights[index] ?? 0;
            h00 += s;
            h01 += s * x;
            h11 += s * x * x;
        });

        yield {
            stepNumber: step,
            entities: snapshot(xs, p, w1 === 0 ? Number.NaN : -w0 / w1, true),
            edges: [],
            description: `Accumulate the information matrix H = [[${h00.toFixed(4)}, ${h01.toFixed(4)}], [${h01.toFixed(4)}, ${h11.toFixed(4)}]].`,
            codeLineNumber: 5,
            layout: "point",
            meta: { w0, w1, p: [...p], h00, h01, h11, logLik: logLikelihood(), iteration },
        };
        step += 1;

        const determinant = h00 * h11 - h01 * h01;
        let d0 = 0;
        let d1 = 0;
        if (Math.abs(determinant) > 1e-12) {
            d0 = (h11 * g0 - h01 * g1) / determinant;
            d1 = (h00 * g1 - h01 * g0) / determinant;
        }
        w0 += d0;
        w1 += d1;
        const updatedP = probabilities();

        yield {
            stepNumber: step,
            entities: snapshot(xs, updatedP, w1 === 0 ? Number.NaN : -w0 / w1, true),
            edges: [],
            description: `Solve H delta = g and update the weights by (${d0.toFixed(5)}, ${d1.toFixed(5)}).`,
            codeLineNumber: 6,
            layout: "point",
            meta: {
                w0,
                w1,
                p: [...updatedP],
                delta0: d0,
                delta1: d1,
                logLik: logLikelihood(),
                iteration,
            },
        };
        step += 1;

        if (Math.hypot(d0, d1) < tolerance) {
            converged = true;
            break;
        }
    }

    const finalP = probabilities();
    yield {
        stepNumber: step,
        entities: snapshot(xs, finalP, w1 === 0 ? Number.NaN : -w0 / w1, false),
        edges: [],
        description: `Done: w0 = ${w0.toFixed(5)}, w1 = ${w1.toFixed(5)}, log likelihood = ${logLikelihood().toFixed(5)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { w0, w1, p: [...finalP], logLik: logLikelihood(), converged },
    };
}

/** The probit regression module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a hidden continuous score for each observation. The score is a straight line in the feature plus Gaussian noise, and we only see whether it landed above zero. The probability of a one is therefore the area under the normal curve to the left of the line, which is the standard normal CDF of w0 + w1 x. Fitting picks the line that makes the observed zeros and ones most plausible.",
        invariants: [
            "Every fitted probability stays strictly between zero and one.",
            "The information matrix is positive definite while the fitted probabilities are not all zero or one.",
            "The log likelihood never decreases along a Fisher-scoring step for this concave model.",
        ],
        correctness:
            "The log likelihood of independent Bernoulli observations with probit probabilities is concave in the weights. Fisher scoring replaces the observed Hessian by its expectation, which is the information matrix, so each step is a Newton step on a locally quadratic approximation. The gradient vanishes exactly at the maximum likelihood estimate, and the iterates converge to it from any finite starting point.",
        complexityRationale:
            "Each Newton iteration visits all n observations a constant number of times, so time is O(iterations * n). The generator records every observation in every frame, giving O(iterations * n) stored entities; the working state itself is O(n).",
        uses: [
            "Dose-response modeling in toxicology and pharmacology",
            "Credit scoring and default probability models",
            "Latent-variable models where a Gaussian error is more natural than a logistic one",
        ],
        references: [
            "Bliss, The Method of Probits, Science, 1934",
            "McCullagh and Nelder, Generalized Linear Models, Chapter 4",
            "Abramowitz and Stegun, Handbook of Mathematical Functions, formula 7.1.26",
        ],
        workedExample:
            "With one observation at x = 0 that is a one, the first step starts from p = 0.5 and density phi(0) = 0.3989. The gradient is 0.7979 and the information is 0.6366, so the intercept moves to 1.2533. The fitted probability rises from 0.5 to about 0.895, and the next iteration refines it further.",
    },
    id: "probit-regression",
    name: "Probit Regression",
    category: "ml-ai",
    complexity: { time: "O(iterations * n)", space: "O(iterations * n)" },
    defaultInput: {
        xs: [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2],
        ys: [0, 0, 0, 1, 0, 1, 0, 1, 1],
        steps: 6,
        tolerance: 1e-6,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the weights w0 and w1 to zero",
        "repeat Newton iterations until the step is small",
        "compute eta = w0 + w1 x and fitted p = Phi(eta)",
        "compute working weights s = phi(eta)^2 / (p (1 - p))",
        "accumulate the gradient g = sum (y - p) phi/(p(1-p)) [1, x]",
        "accumulate the information H = sum s [1, x]^T [1, x]",
        "solve H delta = g and update w = w + delta",
        "done: report the weights and the log likelihood",
    ],
};

export default module;
