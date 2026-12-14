/**
 * dagostino-pearson-test.ts - D'Agostino-Pearson Omnibus Normality Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The D'Agostino-Pearson test combines two normality checks into one omnibus
 * statistic. Sample skewness is standardized and transformed into a normal
 * score Z1, sample kurtosis is standardized and transformed into a normal
 * score Z2 using the Anscombe-Glynn correction, and the statistic is
 * K squared = Z1 squared + Z2 squared. Under normality it follows a
 * chi-square law with two degrees of freedom.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n sample values
 *   Space: O(n) for the displayed bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each sample value is drawn as a bar.
 *   - The current value is highlighted while the moments accumulate.
 *   - The final frame reports both z-scores, the statistic, and the p-value.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Input {
    values?: number[];
}

const FALLBACK = [2.1, 2.5, 2.9, 3.2, 3.6, 4.0, 4.4, 5.1, 5.5, 6.0, 6.7, 7.2];

function makeBars(values: number[], active: number, done: boolean): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(2),
        value,
        state: done ? "sorted" : index === active ? "comparing" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Skewness transform of D'Agostino (1970). */
function skewZ(skewness: number, n: number): number {
    const y = skewness * Math.sqrt(((n + 1) * (n + 3)) / (6 * (n - 2)));
    const beta2 =
        (3 * (n * n + 27 * n - 70) * (n + 1) * (n + 3)) / ((n - 2) * (n + 5) * (n + 7) * (n + 9));
    const w2 = -1 + Math.sqrt(2 * (beta2 - 1));
    const delta = 1 / Math.sqrt(0.5 * Math.log(w2));
    const alpha = Math.sqrt(2 / (w2 - 1));
    return delta * Math.asinh(y / alpha);
}

/** Kurtosis transform of Anscombe and Glynn (1983). */
function kurtosisZ(kurtosis: number, n: number): number {
    const expected = (3 * (n - 1)) / (n + 1);
    const variance = (24 * n * (n - 2) * (n - 3)) / ((n + 1) * (n + 1) * (n + 3) * (n + 5));
    const x = (kurtosis - expected) / Math.sqrt(variance);
    const sqrtBeta1 =
        ((6 * (n * n - 5 * n + 2)) / ((n + 7) * (n + 9))) *
        Math.sqrt((6 * (n + 3) * (n + 5)) / (n * (n - 2) * (n - 3)));
    const a = 6 + (8 / sqrtBeta1) * (2 / sqrtBeta1 + Math.sqrt(1 + 4 / (sqrtBeta1 * sqrtBeta1)));
    const term = (1 - 2 / a) / (1 + x * Math.sqrt(2 / (a - 4)));
    return (1 - 2 / (9 * a) - Math.cbrt(term)) / Math.sqrt(2 / (9 * a));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const cleaned = Array.isArray(task.values)
        ? task.values.map((value) => Number(value)).filter((value) => Number.isFinite(value))
        : [];
    const values = cleaned.length >= 8 ? cleaned : FALLBACK;
    const n = values.length;
    const mean = values.reduce((total, value) => total + value, 0) / n;
    let m2 = 0;
    let m3 = 0;
    let m4 = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(values, -1, false),
        edges: [],
        description: `Test ${n} values for normality around the sample mean ${mean.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, mean },
    };
    step += 1;

    for (let index = 0; index < n; index += 1) {
        const deviation = (values[index] ?? 0) - mean;
        const squared = deviation * deviation;
        m2 += squared;
        m3 += squared * deviation;
        m4 += squared * squared;
        yield {
            stepNumber: step,
            entities: makeBars(values, index, false),
            edges: [],
            description: `Value ${(values[index] ?? 0).toFixed(2)} contributes ${deviation.toFixed(4)} to the central moments.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { index, m2, m3, m4 },
        };
        step += 1;
    }

    m2 /= n;
    m3 /= n;
    m4 /= n;
    const skewness = m2 > 0 ? m3 / Math.pow(m2, 1.5) : 0;
    const kurtosis = m2 > 0 ? m4 / (m2 * m2) : 0;
    yield {
        stepNumber: step,
        entities: makeBars(values, -1, false),
        edges: [],
        description: `Standardized moments: skewness ${skewness.toFixed(4)}, kurtosis ${kurtosis.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { skewness, kurtosis, excess: kurtosis - 3 },
    };
    step += 1;

    const z1 = skewZ(skewness, n);
    yield {
        stepNumber: step,
        entities: makeBars(values, -1, false),
        edges: [],
        description: `Transform skewness into the normal score Z1 = ${z1.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { z1 },
    };
    step += 1;

    const z2 = kurtosisZ(kurtosis, n);
    yield {
        stepNumber: step,
        entities: makeBars(values, -1, false),
        edges: [],
        description: `Transform kurtosis into the normal score Z2 = ${z2.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { z1, z2 },
    };
    step += 1;

    const k2 = z1 * z1 + z2 * z2;
    yield {
        stepNumber: step,
        entities: makeBars(values, -1, false),
        edges: [],
        description: `Combine the scores: K squared = ${z1.toFixed(4)}^2 + ${z2.toFixed(4)}^2 = ${k2.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { z1, z2, k2 },
    };
    step += 1;

    const pValue = Math.exp(-k2 / 2);
    yield {
        stepNumber: step,
        entities: makeBars(values, -1, false),
        edges: [],
        description: `The chi-square tail with two degrees of freedom gives p = ${pValue.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { k2, pValue },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, -1, true),
        edges: [],
        description: `Done: ${pValue < 0.05 ? "reject normality at the 5 percent level" : "do not reject normality at the 5 percent level"}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { z1, z2, k2, pValue, rejectAtFivePercent: pValue < 0.05 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A normal sample is symmetric and has a known tail weight. Skewness and kurtosis measure those two departures, but their sampling distributions are skewed for small samples, so raw values are hard to compare. The test first converts each one into a z-score that is approximately standard normal, then adds the squares, which is exactly how independent normal scores combine.",
        invariants: [
            "The statistic is nonnegative because it is a sum of two squares.",
            "A symmetric sample has zero sample skewness and therefore Z1 equal to zero.",
            "For large n the two transformed scores are approximately independent standard normal variables.",
        ],
        correctness:
            "The skewness transform of D'Agostino maps the sample skewness to a variable that converges to a standard normal, and the Anscombe-Glynn transform does the same for kurtosis. Under the null hypothesis the two are asymptotically independent, so the sum of their squares converges to a chi-square law with two degrees of freedom. The survival function of that law is exp(-K squared / 2), which is the reported p-value.",
        complexityRationale:
            "One pass over the n values accumulates the second, third, and fourth central moments, and every later step is a constant amount of arithmetic. Only the bars and the accumulators are stored, so time is O(n) and space is O(n).",
        uses: [
            "Screening residuals before fitting a normal model",
            "Validating t-test assumptions on a sample",
            "Detecting fat tails in financial returns",
        ],
        references: [
            "D'Agostino and Pearson, Tests for Departure from Normality, Biometrika, 1973",
            "D'Agostino, Transformation to Normality of the Null Distribution of g1, Biometrika, 1970",
            "Anscombe and Glynn, Distribution of the Kurtosis Statistic b2 for Normal Samples, Biometrika, 1983",
        ],
        workedExample:
            "For the symmetric sample -4, -2, 0, 2, 4 the skewness is zero, so Z1 is zero. The kurtosis is below three, so Z2 is negative, and K squared is just Z2 squared. A right-skewed sample with one large value raises both scores and produces a small p-value.",
    },
    id: "dagostino-pearson-test",
    name: "D'Agostino-Pearson Test",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { values: FALLBACK },
    visualType: "array",
    run,
    pseudocode: [
        "read n values and compute the sample mean",
        "accumulate the second, third, and fourth central moments",
        "set skewness to m3 over m2 to the three-halves and kurtosis to m4 over m2 squared",
        "transform skewness into the normal score Z1",
        "transform kurtosis into the normal score Z2",
        "combine the scores as K squared = Z1 squared + Z2 squared",
        "set the tail probability to exp(-K squared / 2)",
        "done: reject normality when the probability is below alpha",
    ],
};

export default module;
