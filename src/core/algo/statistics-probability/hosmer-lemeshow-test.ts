/**
 * hosmer-lemeshow-test.ts - Hosmer-Lemeshow Calibration Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A probabilistic classifier is calibrated when events it scores at 30 percent
 * happen about 30 percent of the time. The Hosmer-Lemeshow test sorts the
 * observations by predicted probability, cuts the sorted list into g groups of
 * nearly equal size, and compares the observed event count in each group with
 * the expected count (the sum of predicted probabilities). The squared gaps,
 * standardized by the binomial variance of each group, add up to a statistic
 * that is approximately chi-square with g - 2 degrees of freedom when the model
 * is calibrated.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for sorting n observations
 *   Space: O(n) for the sorted order and displayed bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation, height equal to its predicted probability,
 *     ordered from lowest to highest prediction.
 *   - The current group is highlighted while its observed and expected counts
 *     are accumulated.
 *   - meta carries the running statistic plus the final p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CalibrationInput {
    predicted?: number[];
    observed?: number[];
    groups?: number;
}

/** Natural log of the gamma function (Lanczos approximation). */
function logGamma(x: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let y = x;
    const temp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        y += 1;
        series += coefficient / y;
    }
    return -temp + Math.log((2.5066282746310005 * series) / x);
}

/** Regularized lower incomplete gamma P(a, x) by its power series. */
function gammaSeries(a: number, x: number): number {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let i = 0; i < 500; i += 1) {
        ap += 1;
        del *= x / ap;
        sum += del;
        if (Math.abs(del) < Math.abs(sum) * 1e-16) {
            break;
        }
    }
    return sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
}

/** Regularized upper incomplete gamma Q(a, x) by its continued fraction. */
function gammaContinuedFraction(a: number, x: number): number {
    const tiny = 1e-300;
    let b = x + 1 - a;
    let c = 1 / tiny;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i <= 500; i += 1) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b;
        if (Math.abs(d) < tiny) {
            d = tiny;
        }
        c = b + an / c;
        if (Math.abs(c) < tiny) {
            c = tiny;
        }
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-16) {
            break;
        }
    }
    return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

/** Survival function of the chi-square distribution. */
function chiSquareSurvival(x: number, df: number): number {
    if (!(x > 0) || df <= 0) {
        return 1;
    }
    const a = df / 2;
    const y = x / 2;
    return y < a + 1 ? 1 - gammaSeries(a, y) : gammaContinuedFraction(a, y);
}

/** Build bars in sorted order with the active group highlighted. */
function makeBars(
    order: number[],
    predicted: number[],
    observed: number[],
    groupOf: Map<number, number>,
    activeGroup: number,
): VisualEntity[] {
    return order.map((index, position) => {
        const group = groupOf.get(index) ?? -1;
        let state: EntityState = "idle";
        if (group >= 0 && group === activeGroup) {
            state = "highlight";
        } else if (group >= 0 && group < activeGroup) {
            state = "visited";
        }
        return {
            id: `obs-${index}`,
            type: "bar" as const,
            label: `p=${(predicted[index] ?? 0).toFixed(2)} y=${observed[index] ?? 0}${group >= 0 ? ` g${group + 1}` : ""}`,
            value: predicted[index] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                position,
                predicted: predicted[index] ?? 0,
                observed: observed[index] ?? 0,
                group,
            },
        };
    });
}

/** Hosmer-Lemeshow generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CalibrationInput | null) ?? {};
    const rawPredicted = Array.isArray(task.predicted)
        ? task.predicted
        : [0.05, 0.08, 0.12, 0.15, 0.18, 0.22, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9];
    const rawObserved = Array.isArray(task.observed)
        ? task.observed
        : [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    const n = Math.min(rawPredicted.length, rawObserved.length);
    const predicted: number[] = [];
    const observed: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const p = rawPredicted[i];
        const y = rawObserved[i];
        predicted.push(typeof p === "number" && Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0);
        observed.push(typeof y === "number" && Number.isFinite(y) ? Math.min(1, Math.max(0, y)) : 0);
    }
    const requested = typeof task.groups === "number" ? Math.floor(task.groups) : 5;
    const g = Math.max(1, Math.min(requested, n));

    const order = Array.from({ length: n }, (_value, index) => index);
    const groupOf = new Map<number, number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(order, predicted, observed, groupOf, -1),
        edges: [],
        description: `Read ${n} predictions and outcomes; planning ${g} calibration groups.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, groups: g, predicted: [...predicted], observed: [...observed] },
    };
    step += 1;

    order.sort((a, b) => (predicted[a] ?? 0) - (predicted[b] ?? 0) || a - b);
    yield {
        stepNumber: step,
        entities: makeBars(order, predicted, observed, groupOf, -1),
        edges: [],
        description: "Sorted the observations by predicted probability.",
        codeLineNumber: 1,
        layout: "array",
        meta: { n, groups: g, order: [...order] },
    };
    step += 1;

    for (let s = 0; s < g; s += 1) {
        const start = Math.floor((s * n) / g);
        const end = Math.floor(((s + 1) * n) / g);
        for (let position = start; position < end; position += 1) {
            const index = order[position];
            if (index !== undefined) {
                groupOf.set(index, s);
            }
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(order, predicted, observed, groupOf, -1),
        edges: [],
        description: `Assigned the sorted observations to ${g} groups of nearly equal size.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n, groups: g, sizes: Array.from({ length: g }, (_v, s) => Math.floor(((s + 1) * n) / g) - Math.floor((s * n) / g)) },
    };
    step += 1;

    let statistic = 0;
    const table: { group: number; size: number; expected: number; observed: number; term: number }[] = [];

    for (let s = 0; s < g; s += 1) {
        const members = order.filter((index) => groupOf.get(index) === s);
        const size = members.length;
        const expected = members.reduce((sum, index) => sum + (predicted[index] ?? 0), 0);
        const events = members.reduce((sum, index) => sum + (observed[index] ?? 0), 0);

        yield {
            stepNumber: step,
            entities: makeBars(order, predicted, observed, groupOf, s),
            edges: [],
            description: `Group ${s + 1}: size ${size}, expected ${expected.toFixed(4)}, observed ${events}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { group: s, size, expected, observed: events, statistic },
        };
        step += 1;

        const variance = expected * (1 - expected / Math.max(1, size));
        const term = variance > 1e-12 ? ((events - expected) * (events - expected)) / variance : 0;
        statistic += term;
        table.push({ group: s, size, expected, observed: events, term });

        yield {
            stepNumber: step,
            entities: makeBars(order, predicted, observed, groupOf, s),
            edges: [],
            description: `Group ${s + 1} contributes ${term.toFixed(6)}; running statistic ${statistic.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { group: s, term, statistic, table: table.map((row) => [row.expected, row.observed]) },
        };
        step += 1;
    }

    const df = Math.max(1, g - 2);
    yield {
        stepNumber: step,
        entities: makeBars(order, predicted, observed, groupOf, -1),
        edges: [],
        description: `Degrees of freedom are g - 2 = ${g - 2} (treated as ${df} when g < 3).`,
        codeLineNumber: 5,
        layout: "array",
        meta: { groups: g, df },
    };
    step += 1;

    const pValue = chiSquareSurvival(statistic, df);
    yield {
        stepNumber: step,
        entities: makeBars(order, predicted, observed, groupOf, -1),
        edges: [],
        description: `Chi-square survival at ${statistic.toFixed(6)} with ${df} df is ${pValue.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { statistic, df, pValue },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(order, predicted, observed, groupOf, -1),
        edges: [],
        description: `Done: Hosmer-Lemeshow statistic ${statistic.toFixed(4)} with ${df} df, p-value ${pValue.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { statistic, df, pValue, groups: g, n },
    };
}

/** Hosmer-Lemeshow module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Rank every case by the probability the model assigned, then check group by group whether the number of events that actually happened matches the number the model expected. A well-calibrated model has small gaps everywhere; a model that is too confident in either direction produces large standardized gaps, and the sum of those gaps behaves like a chi-square variable.",
        invariants: [
            "The groups partition the sorted observations, so their sizes sum to n.",
            "The expected counts sum to the total predicted probability and the observed counts sum to the total number of events.",
            "Each group's term is nonnegative, so the statistic never decreases as groups are added.",
        ],
        correctness:
            "Within a group the event count is approximately binomial with mean E_g and variance E_g (1 - E_g / n_g) under calibration, so each standardized squared gap is approximately chi-square with one degree of freedom. The g groups contribute g pieces constrained by two sums (total events and total expected), leaving g - 2 degrees of freedom; the terms are asymptotically independent chi-square, so their sum has the chi-square distribution used for the p-value.",
        complexityRationale:
            "Sorting the n observations dominates at O(n log n); grouping, summing, and the chi-square tail are linear or constant. The sorted order and the n display bars are the only storage, O(n).",
        uses: [
            "Checking the calibration of a logistic regression or risk score",
            "Auditing predicted churn, default, or click probabilities",
            "Deciding whether a probability model needs recalibration",
        ],
        references: [
            "Hosmer and Lemeshow, Applied Logistic Regression, 1989",
            "Hosmer, Lemeshow, and Sturdivant, Assessing the Fit of the Logistic Regression Model, 2013",
        ],
        workedExample:
            "With four cases scored 0.1, 0.4, 0.6, 0.9 and outcomes 0, 1, 1, 1 in two groups, group one has expected 0.5 and observed 1, group two has expected 1.5 and observed 2. The two terms are about 0.67 and 0.67, so the statistic is about 1.33 with zero degrees of freedom, which is why g must be at least three for a usable test.",
    },
    id: "hosmer-lemeshow-test",
    name: "Hosmer-Lemeshow Calibration Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        predicted: [0.05, 0.08, 0.12, 0.15, 0.18, 0.22, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9],
        observed: [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1],
        groups: 5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the predicted probabilities and binary outcomes",
        "sort the observations by predicted probability",
        "split the sorted observations into g groups of nearly equal size",
        "for each group, sum the predicted probabilities and the observed outcomes",
        "add (observed - expected)^2 / (expected * (1 - expected / size)) to the statistic",
        "set the degrees of freedom to g - 2",
        "compute the p-value from the chi-square survival function",
        "done: report the statistic, degrees of freedom, and p-value",
    ],
};

export default module;
