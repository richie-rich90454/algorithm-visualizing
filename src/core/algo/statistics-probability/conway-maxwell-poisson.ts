/**
 * conway-maxwell-poisson.ts - Conway-Maxwell-Poisson Distribution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Conway-Maxwell-Poisson family adds a dispersion parameter nu to the
 * Poisson law: the mass at count x is lambda to the x over x factorial to the
 * nu, divided by a normalizing constant Z. When nu is one this is exactly the
 * Poisson distribution, when nu is below one the counts are overdispersed,
 * and when nu is above one they are underdispersed. The normalizer has no
 * closed form, so it is summed term by term until the terms become negligible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K) to sum K terms of the normalizing series
 *   Space: O(K) for the stored terms and probabilities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per count shows its probability, filled once the normalizer is
 *     complete.
 *   - Meta carries the running normalizer, the terms, the mean, and the
 *     variance.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface ConwayInput {
    lambda?: number;
    nu?: number;
    maxX?: number;
}

/** Build probability bars; probabilities are zero until the normalizer is known. */
function makeBars(probabilities: number[], active: number): VisualEntity[] {
    return probabilities.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `P(${index})=${value.toFixed(4)}`,
        value,
        state: index === active ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, count: index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConwayInput | null) ?? {};
    const lambda =
        typeof task.lambda === "number" && task.lambda > 0 ? Math.min(100, task.lambda) : 2.5;
    const nu = typeof task.nu === "number" && task.nu > 0 ? Math.min(10, task.nu) : 0.7;
    const maxX =
        typeof task.maxX === "number" ? Math.max(3, Math.min(40, Math.floor(task.maxX))) : 10;

    const terms: number[] = [];
    let normalizer = 0;
    let cutoff = 0;
    let next = 1;
    for (let x = 0; x < 1000; x += 1) {
        terms.push(next);
        normalizer += next;
        cutoff = x;
        if (x >= 5 && next < 1e-16 * normalizer) {
            break;
        }
        next = (next * lambda) / Math.pow(x + 1, nu);
    }
    const probabilities = terms.map((t) => t / normalizer);
    const shown = probabilities.slice(0, maxX + 1);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(
            shown.map(() => 0),
            -1,
        ),
        edges: [],
        description: `Start the normalizing series for lambda=${lambda} and nu=${nu} at x=0 with term 1.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { lambda, nu, maxX, normalizer: 1, terms: [1], step: 0 },
    };
    step += 1;

    let running = 1;
    for (let x = 1; x <= Math.min(cutoff, 8); x += 1) {
        const t = terms[x] ?? 0;
        running += t;
        yield {
            stepNumber: step,
            entities: makeBars(
                shown.map(() => 0),
                x,
            ),
            edges: [],
            description: `Add x=${x}: term ${t.toExponential(4)}, running normalizer ${running.toFixed(6)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                lambda,
                nu,
                x,
                term: t,
                normalizer: running,
                terms: terms.slice(0, x + 1),
                relative: t / running,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            shown.map(() => 0),
            -1,
        ),
        edges: [],
        description: `Recorded ${terms.length} terms down to a relative size below 1e-16; normalizer ${normalizer.toFixed(8)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { lambda, nu, normalizer, terms: terms.slice(), cutoff },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(shown, -1),
        edges: [],
        description: `Divide each term by Z=${normalizer.toFixed(8)} to obtain the probabilities shown.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { lambda, nu, normalizer, probabilities: probabilities.slice() },
    };
    step += 1;

    const mean = probabilities.reduce((total, p, x) => total + x * p, 0);
    yield {
        stepNumber: step,
        entities: makeBars(shown, Math.round(mean)),
        edges: [],
        description: `Mean ${mean.toFixed(4)} from the probability-weighted counts.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { lambda, nu, mean, normalizer },
    };
    step += 1;

    const variance = probabilities.reduce((total, p, x) => total + (x - mean) * (x - mean) * p, 0);
    yield {
        stepNumber: step,
        entities: makeBars(shown, -1),
        edges: [],
        description: `Variance ${variance.toFixed(4)}; dispersion ratio ${(variance / mean).toFixed(4)} relative to the mean.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { lambda, nu, mean, variance, dispersion: mean === 0 ? 0 : variance / mean },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(shown, -1),
        edges: [],
        description: `Done: COM-Poisson pmf for lambda=${lambda}, nu=${nu}, mean ${mean.toFixed(4)}, variance ${variance.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            lambda,
            nu,
            normalizer,
            mean,
            variance,
            probabilities: probabilities.slice(),
            pmfShown: shown.slice(),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Poisson counts have a fixed relationship between mean and variance: they are equal. Real count data often breaks that rule, with variance much larger than the mean (overdispersion) or smaller (underdispersion). The Conway-Maxwell-Poisson family repairs this by penalizing each count with an extra factorial power nu. Raising counts' weights to a power changes how fast the tail decays, so a single extra parameter bends the distribution from underdispersed through Poisson to overdispersed.",
        invariants: [
            "Every unnormalized term is positive, so the normalizer is positive and increasing.",
            "The probabilities sum to one once the normalizer includes the same support.",
            "With nu equal to one the terms reduce to the Poisson weights and Z equals exp(lambda).",
        ],
        correctness:
            "The mass function is defined as the unnormalized weight divided by the sum of all weights, which is nonnegative and sums to one by construction. The series converges because for large x the ratio of consecutive terms is lambda / x to the nu, which tends to zero for any positive nu. Setting nu to one gives lambda to the x over x factorial, whose sum is exp(lambda), recovering the Poisson law. The mean and variance are the exact first and second moments under the computed mass function over the truncated support, whose tail is below the machine precision of the total.",
        complexityRationale:
            "Each count costs one exponential of a running logarithm, and the loop stops when a term is negligible relative to the accumulated sum, so the work is linear in the number of terms K. Storing the terms and their probabilities also costs O(K).",
        uses: [
            "Modeling overdispersed or underdispersed count data such as word counts",
            "Queueing models where arrivals are more regular than Poisson",
            "Regression with a flexible mean-variance relationship",
        ],
        references: [
            "Conway and Maxwell, A Queueing Model with Service Times Dependent on Queue Size, 1962",
            "Shmueli, Minka, Kadane, Borle, and Boatwright, A Useful Distribution for Fitting Discrete Data: Revival of the Conway-Maxwell-Poisson Distribution, JRSS C, 2005",
        ],
        workedExample:
            "With lambda equal to 2.5 and nu equal to 0.7 the terms are 1, 1.90, 2.63, 3.09, 3.24, and so on; they fall off more slowly than Poisson weights, so the normalizer is larger and the mass is spread over more counts, giving a variance noticeably greater than the mean.",
    },
    id: "conway-maxwell-poisson",
    name: "Conway-Maxwell-Poisson Distribution",
    category: "statistics-probability",
    complexity: { time: "O(K)", space: "O(K)" },
    defaultInput: { lambda: 2.5, nu: 0.7, maxX: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "start the normalizing sum with the term at x = 0",
        "add terms until the next one is negligible relative to the sum",
        "record each unnormalized term lambda^x / (x!)^nu",
        "divide every term by the normalizing constant to get the pmf",
        "form the mean as the pmf-weighted average of x",
        "form the variance as the pmf-weighted average of (x - mean)^2",
        "done: report the pmf, mean, and variance",
    ],
};

export default module;
