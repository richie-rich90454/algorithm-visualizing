/**
 * rao-score-test.ts - Rao's Score Test for a Binomial Proportion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The score test checks a null value of a parameter using only the derivative
 * of the log likelihood at that value, so the alternative never has to be
 * fitted. For Bernoulli data with null success probability theta0, the score is
 *
 *   U = (successes - n theta0) / (theta0 (1 - theta0)),
 *
 * and the Fisher information is I = n / (theta0 (1 - theta0)). The statistic
 * U squared over I reduces to the familiar z squared, which is compared with a
 * chi-square critical value with one degree of freedom.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to tally the sample
 *   Space: O(1) beyond the observations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation, colored as it is tallied.
 *   - The final frames add bars for the statistic and the critical value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ScoreInput {
    observations?: number[];
    theta0?: number;
    alpha?: number;
}

/** Error function, Abramowitz and Stegun 7.1.26. */
export function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const p = 0.3275911;
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const t = 1 / (1 + p * ax);
    const poly = ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

/** Standard normal cumulative distribution. */
export function normalCdf(x: number): number {
    return 0.5 * (1 + erf(x / Math.SQRT2));
}

/** Chi-square (one degree of freedom) critical value at the given level. */
export function chiSquareCritical(alpha: number): number {
    let lo = 0;
    let hi = 10;
    for (let i = 0; i < 100; i += 1) {
        const mid = (lo + hi) / 2;
        if (normalCdf(Math.sqrt(mid)) < 1 - alpha / 2) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}

function makeBars(
    observations: number[],
    tally: number,
    statistic: number | null,
    critical: number | null,
): VisualEntity[] {
    const bars: VisualEntity[] = observations.map((value, index) => {
        let state: EntityState = "idle";
        if (index < tally) state = "visited";
        else if (index === tally) state = "comparing";
        return {
            id: `obs-${index}`,
            type: "bar" as const,
            label: String(value),
            value,
            state,
            x: index,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, observation: value },
        };
    });
    if (statistic !== null) {
        bars.push({
            id: "stat-T",
            type: "bar",
            label: `T=${statistic.toFixed(3)}`,
            value: statistic,
            state: "highlight",
            x: observations.length,
            y: 0,
            width: 0,
            height: 0,
            metadata: { summary: true },
        });
    }
    if (critical !== null) {
        bars.push({
            id: "stat-crit",
            type: "bar",
            label: `crit=${critical.toFixed(3)}`,
            value: critical,
            state: "pivot",
            x: observations.length + 1,
            y: 0,
            width: 0,
            height: 0,
            metadata: { summary: true },
        });
    }
    return bars;
}

/** The score test generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ScoreInput | null) ?? {};
    const observations = (task.observations ?? [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1]).map((value) =>
        value > 0 ? 1 : 0,
    );
    const theta0 =
        typeof task.theta0 === "number" ? Math.min(0.99, Math.max(0.01, task.theta0)) : 0.5;
    const alpha = typeof task.alpha === "number" ? task.alpha : 0.05;
    const n = observations.length;
    const successes = observations.reduce<number>((sum, value) => sum + value, 0);
    const score = (successes - n * theta0) / (theta0 * (1 - theta0));
    const info = n / (theta0 * (1 - theta0));
    const statistic = info > 0 ? (score * score) / info : 0;
    const pValue = 2 * (1 - normalCdf(Math.sqrt(statistic)));
    const critical = chiSquareCritical(alpha);
    const reject = statistic > critical;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(observations, 0, null, null),
        edges: [],
        description: `Score test setup: ${n} binary observations, null probability ${theta0}, significance level ${alpha}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            n,
            theta0,
            alpha,
            successes: 0,
            score: 0,
            info: 0,
            statistic: 0,
            pValue: 1,
            critical,
            reject: false,
        },
    };
    step += 1;

    let running = 0;
    for (let index = 0; index < n; index += 1) {
        running += observations[index] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(observations, index + 1, null, null),
            edges: [],
            description: `Observation ${index + 1} is ${observations[index]}; the running success count is ${running}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                n,
                theta0,
                alpha,
                successes: running,
                score: 0,
                info: 0,
                statistic: 0,
                pValue: 1,
                critical,
                reject: false,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(observations, n, null, null),
        edges: [],
        description: `The sample has ${successes} successes out of ${n}, so the score at theta0 is ${score.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: {
            n,
            theta0,
            alpha,
            successes,
            score,
            info: 0,
            statistic: 0,
            pValue: 1,
            critical,
            reject: false,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(observations, n, null, null),
        edges: [],
        description: `The Fisher information at theta0 is n over theta0 (1 - theta0) = ${info.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: {
            n,
            theta0,
            alpha,
            successes,
            score,
            info,
            statistic: 0,
            pValue: 1,
            critical,
            reject: false,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(observations, n, statistic, null),
        edges: [],
        description: `The score statistic is U squared over I = ${statistic.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: {
            n,
            theta0,
            alpha,
            successes,
            score,
            info,
            statistic,
            pValue,
            critical,
            reject: false,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(observations, n, statistic, critical),
        edges: [],
        description: `Compare ${statistic.toFixed(4)} with the chi-square critical value ${critical.toFixed(4)} at level ${alpha}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n, theta0, alpha, successes, score, info, statistic, pValue, critical, reject },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(observations, n, statistic, critical),
        edges: [],
        description: reject
            ? `Done: reject the null hypothesis; the p-value is ${pValue.toFixed(4)}.`
            : `Done: keep the null hypothesis; the p-value is ${pValue.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, theta0, alpha, successes, score, info, statistic, pValue, critical, reject },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A likelihood ratio test compares the best fit under the null with the best fit overall, which means fitting the alternative. The score test asks a cheaper question: at the null value, how steep is the likelihood and how curved is it? A steep slope means the data pull the estimate away from the null, and the curvature sets the scale. Only the null fit is ever needed.",
        invariants: [
            "The score has mean zero under the null hypothesis.",
            "The statistic U squared over I is nonnegative and equals the squared z-score.",
            "Under the null the statistic converges to a chi-square distribution with one degree of freedom.",
        ],
        correctness:
            "For an exponential family, the score is the centered sufficient statistic scaled by the variance function, and the Fisher information is its variance. Dividing the squared score by the information cancels the scale and leaves the square of a standardized sum. A central limit argument makes that sum asymptotically standard normal under the null, so its square is asymptotically chi-square with one degree of freedom. For Bernoulli data this is exactly the one-sample proportion z-test squared.",
        complexityRationale:
            "Tallying the observations is one pass over n values, and the score, information, statistic, and p-value are constant-time arithmetic afterwards. Apart from the stored observations, only a few scalars are needed, so space is O(1).",
        uses: [
            "Testing a proportion without fitting the alternative",
            "Screening many candidate parameters cheaply in model building",
            "Lagrange multiplier tests in econometrics and structural equation models",
        ],
        references: [
            "Rao, Large Sample Tests of Statistical Hypotheses Concerning Several Parameters, 1948",
            "Cox and Hinkley, Theoretical Statistics, Chapter 3",
            "Agresti, Categorical Data Analysis, score and Wald tests",
        ],
        workedExample:
            "With 8 successes in 12 trials and theta0 = 0.5, the score is (8 - 6) / 0.25 = 8 and the information is 12 / 0.25 = 48. The statistic is 64 / 48 = 1.33, far below the 3.84 cutoff, so the p-value is about 0.25 and the null is not rejected.",
    },
    id: "rao-score-test",
    name: "Rao Score Test",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { observations: [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1], theta0: 0.5, alpha: 0.05 },
    visualType: "array",
    run,
    pseudocode: [
        "read the observations, the null parameter, and the significance level",
        "count the successes in the sample",
        "evaluate the score U at the null parameter",
        "evaluate the Fisher information I at the null parameter",
        "form the statistic U squared over I",
        "compare the statistic with the chi-square critical value",
        "done: report the statistic, the p-value, and the decision",
    ],
};

export default module;
