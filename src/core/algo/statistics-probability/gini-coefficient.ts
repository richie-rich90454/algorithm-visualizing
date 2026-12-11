/**
 * gini-coefficient.ts - Gini Coefficient from the Lorenz Curve
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Gini coefficient summarizes how unequal a nonnegative distribution is.
 * Sort the values, plot the cumulative share of the population against the
 * cumulative share of the total, and the result is the Lorenz curve. The area
 * between that curve and the diagonal of perfect equality, doubled, is the
 * Gini coefficient: zero means everyone is equal and close to one means nearly
 * all of the total sits with one member.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for sorting n values
 *   Space: O(n) for the sorted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per sorted value, highlighted as the Lorenz point is built.
 *   - meta records the cumulative sum, population share, income share, and
 *     running trapezoid area.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GiniInput {
    values?: number[];
}

function makeBars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
        value,
        state: (index === active ? "active" : index < active ? "visited" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The Gini coefficient generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GiniInput | null) ?? {};
    const values = Array.isArray(task.values)
        ? task.values
              .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
              .map((value) => Math.max(0, value))
        : [2, 4, 4, 6, 8, 10];
    const sorted = [...values].sort((a, b) => a - b);
    const n = sorted.length;
    const total = sorted.reduce((sum, value) => sum + value, 0);

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(sorted, -1),
        edges: [],
        description: `Sorted ${n} nonnegative values ascending.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { sorted, n },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(sorted, -1),
        edges: [],
        description: `Total of the distribution is ${total}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { total, n },
    };
    step += 1;

    let cumulative = 0;
    let area = 0;
    let previousPopulation = 0;
    let previousIncome = 0;

    for (let i = 0; i < n; i += 1) {
        const value = sorted[i] ?? 0;

        yield {
            stepNumber: step,
            entities: makeBars(sorted, i),
            edges: [],
            description: `Processing sorted value ${i + 1} of ${n}: ${value}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { index: i, value, cumulative, area, n },
        };
        step += 1;

        cumulative += value;
        yield {
            stepNumber: step,
            entities: makeBars(sorted, i),
            edges: [],
            description: `Cumulative sum is now ${cumulative} of ${total}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { index: i, value, cumulative, n },
        };
        step += 1;

        const populationShare = (i + 1) / n;
        const incomeShare = total > 0 ? cumulative / total : populationShare;
        area += (populationShare - previousPopulation) * ((incomeShare + previousIncome) / 2);
        previousPopulation = populationShare;
        previousIncome = incomeShare;

        yield {
            stepNumber: step,
            entities: makeBars(sorted, i),
            edges: [],
            description: `Lorenz point ${i + 1}: population ${(populationShare * 100).toFixed(1)} percent, income ${(incomeShare * 100).toFixed(1)} percent.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                index: i,
                populationShare,
                incomeShare,
                area,
                runningGini: Math.max(0, 1 - 2 * area),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(sorted, -1),
        edges: [],
        description: `Area under the Lorenz curve is ${area.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { area, n, total },
    };
    step += 1;

    const gini = n > 0 ? Math.min(1, Math.max(0, 1 - 2 * area)) : 0;
    yield {
        stepNumber: step,
        entities: makeBars(sorted, -1),
        edges: [],
        description: `Gini = 1 - 2 * ${area.toFixed(6)} = ${gini.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { gini, area },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(sorted, -1),
        edges: [],
        description: `Done: Gini coefficient ${gini.toFixed(6)} for ${n} values.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { gini, n, total },
    };
}

/** The Gini coefficient module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine lining everyone up from poorest to richest and drawing how much of the total each prefix owns. Perfect equality is a straight diagonal; real data sags below it. The Gini coefficient is twice the gap between the diagonal and the sagging curve, so it grows as the rich get richer relative to everyone else.",
        invariants: [
            "The Lorenz curve starts at (0, 0) and ends at (1, 1).",
            "Both cumulative shares are nondecreasing.",
            "The Gini coefficient is one minus twice the area under the Lorenz curve.",
        ],
        correctness:
            "With sorted values x_1 through x_n and mean m, the pairwise formula G = sum over i and j of |x_i - x_j| / (2 n^2 m) is algebraically equal to 1 - 2 times the trapezoid area under the Lorenz curve. The algorithm accumulates exactly that trapezoid area, one segment at a time, so its final value equals the pairwise definition. Nonnegative values guarantee the curve lies below the diagonal and the result lies in [0, 1).",
        complexityRationale:
            "Sorting dominates at O(n log n). The prefix scan is linear, and the sorted copy is the only extra storage.",
        uses: [
            "Measuring income and wealth inequality",
            "Comparing class imbalance or concentration across datasets",
            "Evaluating how evenly a model's predictions are distributed",
        ],
        references: [
            "Gini, Measurement of Inequality of Incomes, The Economic Journal 1921",
            "Lorenz, Methods of Measuring the Concentration of Wealth, Publications of the American Statistical Association 1905",
        ],
        workedExample:
            "For [0, 0, 0, 1] the sorted prefix shares are 0, 0, 0, then 1 over population shares 0.25, 0.5, 0.75, 1. The trapezoid area is 0.125, so the Gini is 1 - 0.25 = 0.75, which matches the pairwise formula for one unit held by one of four people.",
    },
    id: "gini-coefficient",
    name: "Gini Coefficient",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { values: [2, 4, 4, 6, 8, 10] },
    visualType: "array",
    run,
    pseudocode: [
        "collect the values and sort them ascending",
        "compute the total sum of the values",
        "for each value in sorted order",
        "add the value to the running cumulative sum",
        "record the population share and the cumulative income share",
        "add the trapezoid area under the Lorenz curve",
        "set Gini = 1 minus twice the area",
        "done: report the Gini coefficient",
    ],
};

export default module;
