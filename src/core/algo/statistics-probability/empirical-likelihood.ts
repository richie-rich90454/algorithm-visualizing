/**
 * empirical-likelihood.ts - Empirical Likelihood for a Mean
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Empirical likelihood profiles a multinomial distribution over the observed
 * sample. For a candidate mean mu, the profile weights are
 *
 *   p_i(mu) = 1 / (n (1 + lambda (x_i - mu))),
 *
 * where the Lagrange multiplier lambda solves sum of (x_i - mu) / (1 + lambda
 * (x_i - mu)) = 0. The log likelihood ratio -2 log R(mu) is then
 * 2 * sum log(1 + lambda (x_i - mu)). Values of mu whose ratio stays below the
 * chi-square cutoff form a confidence interval that need not be symmetric.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(grid * iterations * n)
 *   Space: O(n) for the weights and the sample
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first row shows the profile weight of every observation.
 *   - The second row shows mu, lambda, the ratio, and the inside flag.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ElInput {
    sample?: number[];
    level?: number;
    grid?: number;
    newton?: number;
}

const CHI2_95 = 3.841458820694124;

/** Chi-square cutoff for one degree of freedom at the given confidence level. */
export function chiSquareCutoff(level: number): number {
    if (Math.abs(level - 0.95) < 1e-12) return CHI2_95;
    if (Math.abs(level - 0.9) < 1e-12) return 2.705543454095404;
    if (Math.abs(level - 0.99) < 1e-12) return 6.634896601021214;
    return CHI2_95;
}

/** Newton step for the multiplier, clamped so every weight stays positive. */
function newtonLambda(x: number[], mu: number, lambda: number): number {
    let f = 0;
    let df = 0;
    for (const xi of x) {
        const d = xi - mu;
        const denom = 1 + lambda * d;
        f += d / denom;
        df -= (d * d) / (denom * denom);
    }
    if (Math.abs(df) < 1e-14) return lambda;
    const lo = -1 / (Math.max(...x) - mu) + 1e-9;
    const hi = 1 / (mu - Math.min(...x)) - 1e-9;
    return Math.min(hi, Math.max(lo, lambda - f / df));
}

/** Profile weights for a candidate mean and multiplier. */
export function profileWeights(x: number[], mu: number, lambda: number): number[] {
    return x.map((xi) => 1 / (x.length * (1 + lambda * (xi - mu))));
}

/** -2 log likelihood ratio at a candidate mean. */
export function elRatio(x: number[], mu: number, lambda: number): number {
    return 2 * x.reduce((sum, xi) => sum + Math.log(1 + lambda * (xi - mu)), 0);
}

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: col,
        y: row,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function makeCells(
    weights: number[],
    mu: number,
    lambda: number,
    ratio: number,
    cutoff: number,
): VisualEntity[] {
    const cells: VisualEntity[] = weights.map((weight, index) =>
        cell(0, index, `p${index}=${weight.toFixed(4)}`, weight, "sorted"),
    );
    cells.push(cell(1, 0, `mu=${mu.toFixed(3)}`, mu, "sorted"));
    cells.push(cell(1, 1, `lam=${lambda.toFixed(4)}`, lambda, "comparing"));
    cells.push(
        cell(1, 2, `ratio=${ratio.toFixed(3)}`, ratio, ratio <= cutoff ? "sorted" : "error"),
    );
    cells.push(
        cell(1, 3, ratio <= cutoff ? "inside" : "outside", ratio <= cutoff ? 1 : 0, "highlight"),
    );
    return cells;
}

/** The empirical likelihood generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ElInput | null) ?? {};
    const sample =
        Array.isArray(task.sample) && task.sample.length > 0
            ? task.sample
            : [2.1, 1.8, 3.0, 2.4, 2.9, 2.2];
    const x = sample.slice().sort((a, b) => a - b);
    const level = typeof task.level === "number" ? task.level : 0.95;
    const gridSize =
        typeof task.grid === "number" ? Math.max(3, Math.min(11, Math.floor(task.grid))) : 5;
    const newtonSteps =
        typeof task.newton === "number" ? Math.max(1, Math.min(8, Math.floor(task.newton))) : 7;
    const cutoff = chiSquareCutoff(level);
    const low = Math.min(...x);
    const high = Math.max(...x);
    const margin = 0.15 * (high - low);
    const grid = Array.from(
        { length: gridSize },
        (_, i) => low + margin + ((high - low - 2 * margin) * i) / (gridSize - 1),
    );

    let step = 0;
    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Empirical likelihood for the mean of ${x.length} observations, confidence level ${level}, cutoff ${cutoff.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n: x.length, level, cutoff, sample: [...x], grid: [...grid] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Profile the candidate means ${grid.map((mu) => mu.toFixed(2)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n: x.length, level, cutoff, grid: [...grid] },
    };
    step += 1;

    const inside: number[] = [];
    for (const mu of grid) {
        let lambda = 0;
        yield {
            stepNumber: step,
            entities: makeCells(
                profileWeights(x, mu, lambda),
                mu,
                lambda,
                elRatio(x, mu, lambda),
                cutoff,
            ),
            edges: [],
            description: `mu = ${mu.toFixed(3)}: start the multiplier lambda at zero.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { mu, lambda, cutoff, weights: profileWeights(x, mu, lambda) },
        };
        step += 1;

        for (let it = 0; it < newtonSteps; it += 1) {
            lambda = newtonLambda(x, mu, lambda);
            yield {
                stepNumber: step,
                entities: makeCells(
                    profileWeights(x, mu, lambda),
                    mu,
                    lambda,
                    elRatio(x, mu, lambda),
                    cutoff,
                ),
                edges: [],
                description: `mu = ${mu.toFixed(3)}, Newton step ${it + 1}: lambda = ${lambda.toFixed(6)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { mu, lambda, cutoff, weights: profileWeights(x, mu, lambda) },
            };
            step += 1;
        }

        const weights = profileWeights(x, mu, lambda);
        const ratio = elRatio(x, mu, lambda);
        yield {
            stepNumber: step,
            entities: makeCells(weights, mu, lambda, ratio, cutoff),
            edges: [],
            description: `mu = ${mu.toFixed(3)}: weights sum to ${weights.reduce((a, b) => a + b, 0).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { mu, lambda, cutoff, weights },
        };
        step += 1;

        const insideFlag = ratio <= cutoff;
        if (insideFlag) inside.push(mu);
        yield {
            stepNumber: step,
            entities: makeCells(weights, mu, lambda, ratio, cutoff),
            edges: [],
            description: `mu = ${mu.toFixed(3)}: -2 log R = ${ratio.toFixed(4)} is ${insideFlag ? "below" : "above"} the cutoff ${cutoff.toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { mu, lambda, ratio, cutoff, inside: insideFlag, weights },
        };
        step += 1;
    }

    const intervalLow = inside.length > 0 ? Math.min(...inside) : NaN;
    const intervalHigh = inside.length > 0 ? Math.max(...inside) : NaN;
    yield {
        stepNumber: step,
        entities: makeCells(
            profileWeights(x, x.reduce((a, b) => a + b, 0) / x.length, 0),
            x.reduce((a, b) => a + b, 0) / x.length,
            0,
            0,
            cutoff,
        ),
        edges: [],
        description: `Keep the means inside the cutoff: the empirical likelihood interval spans [${intervalLow.toFixed(3)}, ${intervalHigh.toFixed(3)}].`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { interval: [intervalLow, intervalHigh], cutoff, inside: [...inside] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Done: ${inside.length} of ${grid.length} candidate means are inside the interval; the profile is widest away from the sample mean.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            interval: [intervalLow, intervalHigh],
            cutoff,
            inside: [...inside],
            sampleMean: x.reduce((a, b) => a + b, 0) / x.length,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A confidence interval for a mean usually assumes a shape such as the normal distribution. Empirical likelihood makes no such assumption: it treats the data as defining a multinomial distribution and asks how much the likelihood drops when the mean is forced to a candidate value. The weights tilt toward observations that pull the mean back to the candidate, and the drop is measured against a chi-square cutoff.",
        invariants: [
            "The profile weights are positive and sum to one for every candidate inside the sample range.",
            "The weights satisfy the mean constraint: the weighted average of the observations equals the candidate mean.",
            "The ratio is zero at the sample mean and grows as the candidate moves away from it.",
        ],
        correctness:
            "Maximizing the multinomial log likelihood subject to the two constraints sum p_i = 1 and sum p_i (x_i - mu) = 0 uses one Lagrange multiplier. The first-order conditions give p_i proportional to 1 over (1 + lambda (x_i - mu)), and the normalization fixes the constant at 1 over n. The profile likelihood ratio is then Wilks' statistic, which converges to a chi-square distribution with one degree of freedom, so cutting at the chi-square quantile yields an asymptotically valid interval.",
        complexityRationale:
            "Each Newton step touches every observation once, and there are a fixed number of steps for each of the grid candidate means, so time is O(grid * iterations * n). Only the sample, the weights, and a few scalars are stored, giving O(n) space.",
        uses: [
            "Confidence intervals for a mean when the distribution is skewed or bounded",
            "Small-sample inference where normal approximations are doubtful",
            "Goodness-of-fit and two-sample comparisons through likelihood ratios",
        ],
        references: [
            "Owen, Empirical Likelihood, 2001",
            "Owen, Empirical Likelihood Ratio Confidence Intervals for a Single Functional, 1988",
            "Hall and La Scala, Methodology and Algorithms of Empirical Likelihood, 1990",
        ],
        workedExample:
            "For the six values 1.8, 2.1, 2.2, 2.4, 2.9, 3.0 the sample mean is about 2.4. At mu = 2.7 the multiplier becomes positive so the weights of the small values rise and those of the large values fall, keeping the weighted mean at 2.7. The ratio is still modest there, which is why the interval extends above the sample mean but not symmetrically.",
    },
    id: "empirical-likelihood",
    name: "Empirical Likelihood",
    category: "statistics-probability",
    complexity: { time: "O(grid * iterations * n)", space: "O(n)" },
    defaultInput: { sample: [2.1, 1.8, 3.0, 2.4, 2.9, 2.2], level: 0.95, grid: 5, newton: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the sample and the confidence level",
        "for each candidate mean mu on a grid",
        "start the Lagrange multiplier lambda at zero",
        "update lambda by a Newton step until it converges",
        "compute the weights p_i = 1 over n times (1 + lambda (x_i - mu))",
        "evaluate the log likelihood ratio -2 log R(mu)",
        "keep mu whose ratio is below the chi-square cutoff",
        "done: report the interval and the weight profile",
    ],
};

export default module;
