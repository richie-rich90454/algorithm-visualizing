/**
 * logit-normal-distribution.ts - Logit-Normal Distribution PDF and CDF
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The logit-normal distribution describes a proportion whose log-odds are
 * normally distributed. If Y is normal with mean mu and standard deviation
 * sigma, then X = 1/(1+exp(-Y)) lives between zero and one and follows this
 * distribution. Its density is the normal density of the logit divided by the
 * Jacobian x(1-x), and its cumulative probability is just the normal CDF of the
 * standardized logit. The median is the logistic of mu; the mean has no simple
 * closed form and is obtained here by numerical integration.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m) for m grid points
 *   Space: O(m) for the density and distribution table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table of x, density f(x), and cumulative F(x).
 *   - The row being evaluated is yellow; finished rows are green.
 *   - meta carries the parameters, median, numerical mean, and the table.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SQRT_TWO_PI = Math.sqrt(2 * Math.PI);

/** Standard normal CDF via the Abramowitz-Stegun polynomial. */
function normalCdf(z: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const density = 0.3989422804014327 * Math.exp((-z * z) / 2);
    const tail =
        density *
        t *
        (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z >= 0 ? 1 - tail : tail;
}

/** Build the three-column table with one active row. */
function makeCells(
    xs: number[],
    pdfs: number[],
    cdfs: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < xs.length; i += 1) {
        const row = [xs[i] ?? 0, pdfs[i] ?? 0, cdfs[i] ?? 0];
        for (let col = 0; col < 3; col += 1) {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (i === active) {
                state = "comparing";
            }
            entities.push({
                id: `cell-${i}-${col}`,
                type: "cell",
                label: (row[col] ?? 0).toFixed(5),
                value: row[col] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col, role: col },
            });
        }
    }
    return entities;
}

/** The logit-normal generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { mu?: number; sigma?: number; points?: number } | null) ?? {};
    const mu = Number.isFinite(Number(task.mu)) ? Number(task.mu) : 0;
    const sigma = Number.isFinite(Number(task.sigma)) && Number(task.sigma) > 0 ? Number(task.sigma) : 0.6;
    const m = Math.min(200, Math.max(5, Math.floor(Number(task.points ?? 21)) || 21));
    const xs = Array.from({ length: m }, (_, i) => (i + 1) / (m + 1));
    const logits = xs.map((x) => Math.log(x / (1 - x)));
    const pdfs = xs.map((x, i) => {
        const z = ((logits[i] ?? 0) - mu) / sigma;
        return Math.exp(-0.5 * z * z) / (sigma * SQRT_TWO_PI * x * (1 - x));
    });
    const cdfs = logits.map((logit) => normalCdf((logit - mu) / sigma));
    const median = 1 / (1 + Math.exp(-mu));

    let mass = 0;
    let firstMoment = 0;
    let secondMoment = 0;
    for (let i = 0; i < m - 1; i += 1) {
        const width = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
        const d0 = pdfs[i] ?? 0;
        const d1 = pdfs[i + 1] ?? 0;
        const x0 = xs[i] ?? 0;
        const x1 = xs[i + 1] ?? 0;
        mass += ((d0 + d1) / 2) * width;
        firstMoment += ((x0 * d0 + x1 * d1) / 2) * width;
        secondMoment += ((x0 * x0 * d0 + x1 * x1 * d1) / 2) * width;
    }
    const mean = mass > 0 ? firstMoment / mass : 0.5;
    const variance = mass > 0 ? secondMoment / mass - mean * mean : 0;

    const meta = (added: number, done: boolean) => ({
        rows: m,
        cols: 3,
        mu,
        sigma,
        median,
        mean: Number(mean.toFixed(6)),
        variance: Number(Math.max(0, variance).toFixed(6)),
        added,
        xs: [...xs],
        pdfs: pdfs.map((value) => Number(value.toFixed(6))),
        cdfs: cdfs.map((value) => Number(value.toFixed(6))),
        done,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Logit-normal with mu = ${mu} and sigma = ${sigma} on ${m} grid points.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Mapped every x to its logit, from ${(logits[0] ?? 0).toFixed(4)} to ${(logits[m - 1] ?? 0).toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    for (let i = 0; i < m; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(xs, pdfs, cdfs, i, false),
            edges: [],
            description: `x = ${(xs[i] ?? 0).toFixed(4)}: logit ${(logits[i] ?? 0).toFixed(4)}, density ${(pdfs[i] ?? 0).toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(i + 1, false),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Cumulative probabilities run from ${(cdfs[0] ?? 0).toFixed(4)} to ${(cdfs[m - 1] ?? 0).toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `The median is the logistic of mu: ${median.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Numerical integration gives mean ${mean.toFixed(4)} and variance ${Math.max(0, variance).toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, true),
        edges: [],
        description: "Done: report the density and cumulative probability table.",
        codeLineNumber: 6,
        layout: "grid",
        meta: meta(m, true),
    };
}

/** The logit-normal module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Probabilities and proportions live between zero and one, but their log-odds can take any real value. Modeling the log-odds as normal is often more natural than modeling the proportion directly, because effects on the odds scale are additive. The resulting density is a bell curve squeezed through the logistic map: it is pulled toward the middle and can be skewed toward either end depending on mu and sigma.",
        invariants: [
            "The density is nonnegative and integrates to one over the open unit interval.",
            "The cumulative probability is monotone and equals the normal CDF of the standardized logit.",
            "The median is exactly the logistic of mu for every positive sigma.",
        ],
        correctness:
            "The change of variables y = logit(x) has derivative 1 over x(1-x), so the density of x is the normal density of y times that derivative. The cumulative probability follows because the map is monotone: P(X <= x) equals P(Y <= logit(x)), which is the normal CDF of the standardized logit. The median maps to the median of Y, which is mu, and the logistic function sends mu back to the unit interval. Numerical integration of the density converges to the true moments as the grid is refined.",
        complexityRationale:
            "Each grid point needs one logarithm, one exponential, and one normal CDF evaluation, so the table costs O(m) time and O(m) space. The trapezoidal moment integrals add another linear pass.",
        uses: [
            "Modeling proportions and rates in ecology and medicine",
            "Bayesian regression on probabilities through log-odds",
            "Compositional data analysis after a log-ratio transform",
        ],
        references: [
            "Aitchison and Shen, Logistic-Normal Distributions: Some Properties and Uses, Biometrika, 1980",
            "Johnson, Kotz and Balakrishnan, Continuous Univariate Distributions, Volume 2",
        ],
        workedExample:
            "With mu = 0 and sigma = 0.6 the median is 0.5 by symmetry. The density is symmetric about 0.5 and slightly higher in the middle than a uniform density, while at x = 0.1 the logit is about -2.197 and the standardized value is -3.66, so the cumulative probability is already small, about 0.0001.",
    },
    id: "logit-normal-distribution",
    name: "Logit-Normal Distribution",
    category: "statistics-probability",
    complexity: { time: "O(m)", space: "O(m)" },
    defaultInput: { mu: 0, sigma: 0.6, points: 21 },
    visualType: "grid",
    run,
    pseudocode: [
        "read location mu and scale sigma",
        "map each x to its logit log(x/(1-x))",
        "density = normal density of the logit / (x(1-x))",
        "cumulative probability = Phi((logit - mu)/sigma)",
        "median = logistic(mu)",
        "integrate x times density for the mean",
        "done: report the density and distribution table",
    ],
};

export default module;
