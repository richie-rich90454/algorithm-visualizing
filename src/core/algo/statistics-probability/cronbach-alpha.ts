/**
 * cronbach-alpha.ts - Cronbach's Alpha
 *
 * Cronbach's alpha measures the internal consistency of a set of items that are
 * meant to measure one underlying quantity. It compares the sum of the item
 * variances with the variance of the total score: if the items hang together,
 * the total varies much more than the items do individually, and alpha is high.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Mean of a column. */
function columnMean(data: number[][], column: number): number {
    if (data.length === 0) {
        return 0;
    }
    return data.reduce((sum, row) => sum + (row[column] ?? 0), 0) / data.length;
}

/** Population variance of a column. */
function columnVariance(data: number[][], column: number): number {
    if (data.length === 0) {
        return 0;
    }
    const mean = columnMean(data, column);
    return data.reduce((sum, row) => sum + ((row[column] ?? 0) - mean) ** 2, 0) / data.length;
}

/** Build one bar per item plus the summary bars. */
function makeBars(
    items: number,
    itemVariances: number[],
    sumItemVariance: number,
    totalVariance: number,
    alpha: number,
    revealed: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < items; i += 1) {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (i < revealed) {
            state = "visited";
        }
        entities.push({
            id: `item-${i}`,
            type: "bar",
            label: `item ${i + 1}`,
            value: itemVariances[i] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "item", index: i, variance: Number((itemVariances[i] ?? 0).toFixed(6)) },
        });
    }
    const summary: Array<[string, string, number, boolean]> = [
        ["sum-items", "sum of item variances", sumItemVariance, revealed >= 2],
        ["total", "total-score variance", totalVariance, revealed >= 3],
        ["alpha", "Cronbach alpha", alpha, revealed >= 4],
    ];
    for (const [id, label, value, shown] of summary) {
        entities.push({
            id,
            type: "bar",
            label,
            value: shown ? value : 0,
            state: done ? "sorted" : shown ? "comparing" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: id, value: Number(value.toFixed(6)), shown },
        });
    }
    return entities;
}

/** The Cronbach's alpha generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { data?: number[][] } | null) ?? {};
    const data: number[][] =
        Array.isArray(task.data) && task.data.length > 1
            ? task.data.map((row) => row.map((value) => Number(value)))
            : [
                  [4, 3, 5, 4],
                  [3, 3, 4, 3],
                  [5, 4, 5, 5],
                  [2, 2, 3, 2],
                  [4, 4, 4, 4],
                  [3, 2, 4, 3],
              ];
    const respondents = data.length;
    const items = Math.max(1, Math.min(...data.map((row) => row.length)));
    const itemMeans = Array.from({ length: items }, (_, i) => columnMean(data, i));
    const itemVariances = Array.from({ length: items }, (_, i) => columnVariance(data, i));
    const sumItemVariance = itemVariances.reduce((sum, value) => sum + value, 0);
    const totals = data.map((row) => row.slice(0, items).reduce((sum, value) => sum + value, 0));
    const totalMean = totals.reduce((sum, value) => sum + value, 0) / Math.max(1, respondents);
    const totalVariance = totals.reduce((sum, value) => sum + (value - totalMean) ** 2, 0) / Math.max(1, respondents);
    const alpha =
        items > 1 && totalVariance > 0
            ? (items / (items - 1)) * (1 - sumItemVariance / totalVariance)
            : 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(items, itemVariances, 0, 0, 0, 0, false),
        edges: [],
        description: `Read ${respondents} respondents by ${items} items.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { respondents, items, revealed: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(items, itemVariances, 0, 0, 0, 1, false),
        edges: [],
        description: `Item means [${itemMeans.map((v) => v.toFixed(3)).join(", ")}] and variances [${itemVariances.map((v) => v.toFixed(3)).join(", ")}].`,
        codeLineNumber: 1,
        layout: "array",
        meta: { respondents, items, revealed: 1, itemMeans: [...itemMeans], itemVariances: [...itemVariances] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(items, itemVariances, sumItemVariance, 0, 0, 2, false),
        edges: [],
        description: `Sum of the item variances is ${sumItemVariance.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { respondents, items, revealed: 2, itemVariances: [...itemVariances], sumItemVariance },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(items, itemVariances, sumItemVariance, totalVariance, 0, 3, false),
        edges: [],
        description: `Total scores have mean ${totalMean.toFixed(3)} and variance ${totalVariance.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { respondents, items, revealed: 3, itemVariances: [...itemVariances], sumItemVariance, totalMean, totalVariance },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(items, itemVariances, sumItemVariance, totalVariance, alpha, 4, false),
        edges: [],
        description: `Alpha is ${items} over ${items - 1} times one minus ${sumItemVariance.toFixed(4)} over ${totalVariance.toFixed(4)} = ${alpha.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { respondents, items, revealed: 4, itemVariances: [...itemVariances], sumItemVariance, totalVariance, alpha },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(items, itemVariances, sumItemVariance, totalVariance, alpha, 5, true),
        edges: [],
        description: `Done: Cronbach's alpha is ${alpha.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { respondents, items, revealed: 5, itemVariances: [...itemVariances], sumItemVariance, totalVariance, alpha },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If several questions measure the same thing, people who score high on one tend to score high on the others. Then the total across questions varies a lot more than any single question does. Alpha turns that observation into a number: it compares the variance of the total with the sum of the individual variances, and it rises as the items agree with each other.",
        invariants: [
            "Every item variance is nonnegative, so the sum of item variances is nonnegative.",
            "The total-score variance equals the sum of all item covariances, including the item variances on the diagonal.",
            "With a positive total variance, alpha is at most one whenever the average inter-item covariance is nonnegative.",
        ],
        correctness:
            "Write the total score as the sum of the items. Its variance is the sum of all entries of the covariance matrix, while the sum of item variances is only the diagonal. Subtracting the diagonal from the total leaves twice the off-diagonal covariance, and the k over k minus 1 factor rescales that surplus into a coefficient between negative infinity and one. When the items are uncorrelated the off-diagonal terms vanish and alpha is zero; when they are perfectly correlated it reaches one.",
        complexityRationale:
            "Computing each item mean and variance scans the respondents once, and the total scores scan them once more, so the time is O(respondents * items) and the space is O(items) for the means, variances, and totals.",
        uses: [
            "Validating psychometric scales and surveys",
            "Checking the internal consistency of test questions",
            "Screening questionnaire items before factor analysis",
        ],
        references: [
            "Cronbach, Coefficient Alpha and the Internal Structure of Tests, 1951",
            "Tavakol and Dennick, Making Sense of Cronbach's Alpha, 2011",
        ],
        workedExample:
            "For four items with variances 0.8, 0.5, 0.5, and 0.8 that sum to 2.6, and a total-score variance of 9, alpha is 4 over 3 times one minus 2.6 over 9, which is about 0.95.",
    },
    id: "cronbach-alpha",
    name: "Cronbach's Alpha",
    category: "statistics-probability",
    complexity: { time: "O(respondents * items)", space: "O(items)" },
    defaultInput: {
        data: [
            [4, 3, 5, 4],
            [3, 3, 4, 3],
            [5, 4, 5, 5],
            [2, 2, 3, 2],
            [4, 4, 4, 4],
            [3, 2, 4, 3],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the respondent-by-item score matrix",
        "compute the mean and variance of each item",
        "add up the item variances",
        "compute each respondent's total score and its variance",
        "combine as k over k minus one times one minus the ratio",
        "done: report Cronbach's alpha",
    ],
};

export default module;
