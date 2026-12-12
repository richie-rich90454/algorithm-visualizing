/**
 * skellam-distribution.ts - Skellam Distribution for the Difference of Counts
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * If X and Y are independent Poisson counts with rates mu1 and mu2, their
 * difference K = X - Y follows the Skellam distribution. Its probability mass
 * function is
 *
 *   P(K = k) = exp(-(mu1 + mu2)) * (mu1 / mu2)^(k/2) * I_k(2 sqrt(mu1 mu2)),
 *
 * where I_k is the modified Bessel function of the first kind. The Bessel value
 * is evaluated from its power series, so no special-function library is needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(range * terms) to evaluate one Bessel series per outcome
 *   Space: O(range) for the probability mass function
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per integer outcome k, from minus range through range.
 *   - The outcome being evaluated is yellow; finished bars are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SkellamInput {
    mu1?: number;
    mu2?: number;
    range?: number;
}

/** Poisson mass function, used when one rate is zero. */
function poissonPmf(k: number, lambda: number): number {
    if (k < 0) return 0;
    if (lambda <= 0) return k === 0 ? 1 : 0;
    let logP = -lambda + k * Math.log(lambda);
    for (let j = 2; j <= k; j += 1) logP -= Math.log(j);
    return Math.exp(logP);
}

/** Modified Bessel function of the first kind I_k(z) by its power series. */
export function besselI(k: number, z: number): number {
    const m = Math.abs(k);
    if (z === 0) return m === 0 ? 1 : 0;
    let term = (z / 2) ** m;
    for (let j = 1; j <= m; j += 1) term /= j;
    let sum = term;
    for (let j = 1; j < 200; j += 1) {
        term *= (z / 2) * (z / 2) / (j * (j + m));
        sum += term;
        if (term < 1e-17 * sum) break;
    }
    return sum;
}

/** Skellam probability mass function at integer k. */
export function skellamPmf(k: number, mu1: number, mu2: number): number {
    if (mu1 <= 0 && mu2 <= 0) return k === 0 ? 1 : 0;
    if (mu2 <= 0) return poissonPmf(k, mu1);
    if (mu1 <= 0) return poissonPmf(-k, mu2);
    const z = 2 * Math.sqrt(mu1 * mu2);
    const logP = -(mu1 + mu2) + 0.5 * k * Math.log(mu1 / mu2) + Math.log(besselI(k, z));
    return Math.exp(logP);
}

/** Build one bar per outcome, with k = index + offset. */
function makeBars(
    values: Array<number | null>,
    offset: number,
    current: number,
    done: boolean,
): VisualEntity[] {
    return values.map((value, index) => {
        const k = index + offset;
        let state: EntityState = "idle";
        if (done || index < current) state = "sorted";
        else if (index === current) state = "comparing";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: value === null ? `k=${k}` : `${k}: ${value.toFixed(4)}`,
            value: value ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, k },
        };
    });
}

/** The Skellam distribution generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SkellamInput | null) ?? {};
    const mu1 = typeof task.mu1 === "number" ? Math.max(0, task.mu1) : 4;
    const mu2 = typeof task.mu2 === "number" ? Math.max(0, task.mu2) : 1;
    const range = typeof task.range === "number" ? Math.max(1, Math.min(8, Math.floor(task.range))) : 5;
    const offset = -range;
    const size = 2 * range + 1;
    const partial: Array<number | null> = new Array<number | null>(size).fill(null);
    const z = 2 * Math.sqrt(mu1 * mu2);
    const mean = mu1 - mu2;
    const variance = mu1 + mu2;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(partial, offset, -1, false),
        edges: [],
        description: `Skellam setup: difference of Poisson counts with rates ${mu1} and ${mu2}, outcomes k = ${-range} to ${range}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { mu1, mu2, range, mean, variance, sum: 0, pmf: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(partial, offset, -1, false),
        edges: [],
        description: `Visit every integer k in the window, with Bessel argument z = 2 sqrt(mu1 mu2) = ${z.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { mu1, mu2, range, z, mean, variance, sum: 0, pmf: [] },
    };
    step += 1;

    for (let k = -range; k <= range; k += 1) {
        const index = k - offset;
        const bessel = besselI(k, z);
        yield {
            stepNumber: step,
            entities: makeBars(partial, offset, index, false),
            edges: [],
            description: `k = ${k}: evaluate I_|k|(${z.toFixed(4)}) from its power series, giving ${bessel.toExponential(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { mu1, mu2, k, bessel, mean, variance, sum: sumOf(partial), pmf: filled(partial) },
        };
        step += 1;

        const probability = skellamPmf(k, mu1, mu2);
        partial[index] = probability;
        yield {
            stepNumber: step,
            entities: makeBars(partial, offset, index, false),
            edges: [],
            description: `k = ${k}: multiply by exp(-(mu1 + mu2)) and (mu1 / mu2)^(k/2) to get P(K = ${k}) = ${probability.toFixed(6)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                mu1,
                mu2,
                k,
                bessel,
                probability,
                mean,
                variance,
                sum: sumOf(partial),
                pmf: filled(partial),
            },
        };
        step += 1;
    }

    const total = sumOf(partial);
    yield {
        stepNumber: step,
        entities: makeBars(partial, offset, size, true),
        edges: [],
        description: `Done: the pmf of K = X - Y has mean ${mean} and variance ${variance}; the plotted mass is ${total.toFixed(6)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { mu1, mu2, range, mean, variance, sum: total, pmf: filled(partial) },
    };
}

function sumOf(values: Array<number | null>): number {
    return values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
}

function filled(values: Array<number | null>): number[] {
    return values.map((value) => value ?? 0);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Poisson count records how many events arrive at a steady rate. If two independent counts are subtracted, the result can be negative and is no longer Poisson. The Skellam distribution is exactly the law of that difference: it is symmetric only when both rates match, it shifts toward the larger rate, and its spread grows with the sum of the rates.",
        invariants: [
            "Every probability is nonnegative and the masses over all integers sum to one.",
            "The mean of the difference is mu1 minus mu2 and the variance is mu1 plus mu2.",
            "The distribution is symmetric about zero when the two rates are equal.",
        ],
        correctness:
            "Condition on the value of the first count: P(K = k) is the sum over j of P(X = j) P(Y = j - k). Writing the Poisson masses explicitly and collecting the factorials produces the Bessel generating function sum over m of (z/2)^(2m+k) / (m! (m+k)!). That is exactly the power series the module evaluates, so each bar equals the convolution of the two Poisson laws rather than an approximation of it.",
        complexityRationale:
            "Each Bessel value is a series whose terms shrink rapidly, so a bounded number of terms is enough for double precision. One series is evaluated for each of the 2 range + 1 outcomes, giving O(range * terms) time, and the pmf array uses O(range) space.",
        uses: [
            "Modeling the net score difference between two independent event streams",
            "Sports or queueing counts where arrivals and departures are separate Poisson processes",
            "Testing whether two counts are consistent with a common rate",
        ],
        references: [
            "Skellam, The Frequency Distribution of the Difference between Two Poisson Variates, 1946",
            "Abramowitz and Stegun, Handbook of Mathematical Functions, Chapter 9, Bessel functions",
            "Ross, Introduction to Probability Models, Poisson processes",
        ],
        workedExample:
            "With rates 4 and 1, z is 4 and the mean difference is 3. The central probability P(K = 3) uses I_3(4), which the series evaluates as about 5.8, and multiplying by exp(-5) and 2^1.5 gives roughly 0.19. The whole curve is skewed toward positive k because the first count is the larger one.",
    },
    id: "skellam-distribution",
    name: "Skellam Distribution",
    category: "statistics-probability",
    complexity: { time: "O(range * terms)", space: "O(range)" },
    defaultInput: { mu1: 4, mu2: 1, range: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "read the rates mu1 and mu2 of the two Poisson counts",
        "for each integer k in the visible range",
        "evaluate the modified Bessel function I_k at z = 2 sqrt(mu1 mu2) by its power series",
        "multiply by exp(-(mu1 + mu2)) and (mu1 / mu2)^(k/2) to get P(K = k)",
        "done: report the pmf, whose mean is mu1 - mu2 and variance is mu1 + mu2",
    ],
};

export default module;
