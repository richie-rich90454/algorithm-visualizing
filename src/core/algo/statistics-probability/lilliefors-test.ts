/**
 * lilliefors-test.ts - Lilliefors Test for Normality
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Kolmogorov-Smirnov test compares a sample against a fully specified
 * distribution. When the mean and standard deviation are estimated from the
 * same sample, the KS critical values are no longer valid and the test becomes
 * far too conservative. Lilliefors solved this by computing the KS distance
 * against the fitted normal CDF and using a null distribution obtained under
 * that fitting, which gives the correct (smaller) critical values.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for sorting n observations
 *   Space: O(n) for the sorted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per sorted observation, highlighted as it is processed.
 *   - meta carries the running mean, standard deviation, the normal CDF at
 *     each point, and both one-sided KS distances D+ and D-.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    values?: number[];
}

/** Standard normal CDF via the Abramowitz-Stegun erf approximation. */
function normalCdf(z: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const poly =
        t *
        (0.31938153 +
            t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    const tail = (Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI)) * poly;
    return z >= 0 ? 1 - tail : tail;
}

/** Build sorted-value bars with the current observation highlighted. */
function makeBars(values: number[], active: number, done: boolean): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === active) state = "active";
        else if (index < active) state = "visited";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `x${index + 1}=${value.toFixed(2)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, value },
        };
    });
}

/** The Lilliefors normality test. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const raw = Array.isArray(task.values)
        ? task.values.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
        : [2.1, 1.8, 3.4, 2.9, 2.2, 3.0, 2.5, 1.9, 2.7, 3.1];
    const values = [...raw].sort((a, b) => a - b);
    const n = values.length;
    const mean = n > 0 ? values.reduce((acc, x) => acc + x, 0) / n : 0;
    const sd =
        n > 1
            ? Math.sqrt(values.reduce((acc, x) => acc + (x - mean) * (x - mean), 0) / (n - 1))
            : 0;
    const safeSd = sd > 0 ? sd : 1;

    let dPlus = 0;
    let dMinus = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(values, -1, false),
        edges: [],
        description: `Sort ${n} observations and estimate mean ${mean.toFixed(4)} and standard deviation ${safeSd.toFixed(4)} from the sample.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, mean, sd: safeSd, dPlus, dMinus },
    };
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const x = values[i] ?? 0;
        const z = (x - mean) / safeSd;
        const cdf = normalCdf(z);
        yield {
            stepNumber: step,
            entities: makeBars(values, i, false),
            edges: [],
            description: `Observation ${i + 1}: x = ${x.toFixed(3)}, z = ${z.toFixed(4)}, normal CDF = ${cdf.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { index: i, x, z, cdf, dPlus, dMinus },
        };
        step += 1;

        const upper = (i + 1) / n;
        dPlus = Math.max(dPlus, upper - cdf);
        yield {
            stepNumber: step,
            entities: makeBars(values, i, false),
            edges: [],
            description: `Empirical CDF above the fit: ${upper.toFixed(4)} - ${cdf.toFixed(4)}; D+ = ${dPlus.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { index: i, empirical: upper, cdf, dPlus, dMinus },
        };
        step += 1;

        const lower = i / n;
        dMinus = Math.max(dMinus, cdf - lower);
        yield {
            stepNumber: step,
            entities: makeBars(values, i, false),
            edges: [],
            description: `Fit above the empirical CDF: ${cdf.toFixed(4)} - ${lower.toFixed(4)}; D- = ${dMinus.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { index: i, empirical: lower, cdf, dPlus, dMinus },
        };
        step += 1;
    }

    const dStat = Math.max(dPlus, dMinus);
    yield {
        stepNumber: step,
        entities: makeBars(values, -1, false),
        edges: [],
        description: `Combine the two sides: D = max(D+, D-) = max(${dPlus.toFixed(4)}, ${dMinus.toFixed(4)}) = ${dStat.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { dPlus, dMinus, dStat },
    };
    step += 1;

    const critical = n > 0 ? 0.886 / Math.sqrt(n) : Infinity;
    yield {
        stepNumber: step,
        entities: makeBars(values, -1, false),
        edges: [],
        description: `Large-sample 5 percent critical value for the fitted-parameter test: 0.886 / sqrt(${n}) = ${critical.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { dPlus, dMinus, dStat, critical, alpha: 0.05 },
    };
    step += 1;

    const reject = dStat > critical;
    yield {
        stepNumber: step,
        entities: makeBars(values, -1, true),
        edges: [],
        description: `Done: D = ${dStat.toFixed(4)} ${reject ? "exceeds" : "does not exceed"} ${critical.toFixed(4)}, so ${reject ? "reject" : "fail to reject"} normality at the 5 percent level.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { dPlus, dMinus, dStat, critical, reject },
    };
}

/** The Lilliefors module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A normality test that plugs in the sample mean and standard deviation is really asking whether the data could have come from some normal distribution, not a particular one. That extra freedom makes the usual Kolmogorov-Smirnov distance smaller even when the data are normal. Lilliefors measured how much smaller by simulating the distance under a fitted normal and produced corrected critical values.",
        invariants: [
            "The mean and standard deviation are estimated once and held fixed while the CDF is compared at every point.",
            "D+ and D- are running maxima and never decrease.",
            "The final statistic is the larger of the two one-sided distances.",
        ],
        correctness:
            "For each sorted point the empirical CDF jumps by 1/n while the fitted normal CDF is continuous. The largest positive discrepancy between the empirical step and the fit is D+, the largest negative discrepancy is D-, and the two-sided distance is their maximum. Because the parameters are estimated from the same data, the statistic is stochastically smaller than the ordinary KS statistic, which is exactly why the Lilliefors critical value is smaller than the KS one.",
        complexityRationale:
            "Sorting dominates with O(n log n) comparisons. The single pass over the sorted sample performs a constant amount of work per point, so the total is O(n log n) time and O(n) space for the sorted copy.",
        uses: [
            "Checking residuals before applying normal-theory methods",
            "Screening features for normality in preprocessing pipelines",
            "Deciding between parametric and nonparametric tests",
        ],
        references: [
            "Lilliefors, On the Kolmogorov-Smirnov Test for Normality with Mean and Variance Unknown, JASA, 1967",
            "Dallal and Wilkinson, An Analytic Approximation to the Distribution of Lilliefors' Test Statistic for Normality, The American Statistician, 1986",
        ],
        workedExample:
            "For the sample (1.8, 1.9, 2.1, 2.2, 2.5, 2.7, 2.9, 3.0, 3.1, 3.4) the mean is 2.56 and the standard deviation is about 0.55. At the smallest point z is about -1.39 with CDF about 0.08, while the empirical CDF is 0.1, so D+ becomes about 0.02. The largest gap over all points gives D, which is then compared with 0.886 / sqrt(10) = 0.280.",
    },
    id: "lilliefors-test",
    name: "Lilliefors Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { values: [2.1, 1.8, 3.4, 2.9, 2.2, 3.0, 2.5, 1.9, 2.7, 3.1] },
    visualType: "array",
    run,
    pseudocode: [
        "sort the sample and estimate its mean and standard deviation",
        "for each sorted observation: form z and the fitted normal CDF",
        "update D+ = max(D+, i/n - CDF(z))",
        "update D- = max(D-, CDF(z) - (i-1)/n)",
        "set D = max(D+, D-)",
        "compare D with the Lilliefors critical value 0.886 / sqrt(n)",
        "done: reject normality when D exceeds the critical value",
    ],
};

export default module;
