/**
 * hodges-lehmann-estimator.ts - Hodges-Lehmann Shift Estimator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Hodges-Lehmann estimator is the median of all pairwise Walsh averages
 * (x_i + x_j) / 2 with i <= j. It estimates the center of a symmetric
 * distribution and is the shift estimate that accompanies the Wilcoxon
 * signed-rank test. It is far more resistant to outliers than the sample
 * mean, and it uses every pair rather than only the individual values.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 log n) for n values, dominated by sorting the averages
 *   Space: O(n^2) for the list of Walsh averages
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the Walsh averages in the order they are produced.
 *   - The pair being averaged is highlighted; the final frame is sorted.
 *   - meta carries the pair indices, the new average, and the median.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HlInput {
    values?: number[];
}

/** Median of an already sorted array. */
function median(sorted: number[]): number {
    if (sorted.length === 0) {
        return 0;
    }
    const middle = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) {
        return sorted[middle] ?? 0;
    }
    return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/** Build bars for the Walsh averages, highlighting the newest one. */
function makeBars(averages: number[], state: EntityState): VisualEntity[] {
    return averages.map((value, index) => ({
        id: `avg-${index}`,
        type: "bar",
        label: value.toFixed(3),
        value,
        state: index === averages.length - 1 ? state : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Hodges-Lehmann generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HlInput | null) ?? {};
    const values =
        Array.isArray(task.values) && task.values.length > 0
            ? task.values.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
            : [3.1, 2.4, 7.9, 3.5, 2.8, 4.2];
    const averages: number[] = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(averages, "idle"),
        edges: [],
        description: `Read ${values.length} sample values: (${values.map((value) => value.toFixed(2)).join(", ")}).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { values: values.length, pairs: 0, median: 0 },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeBars(averages, "idle"),
        edges: [],
        description: "Initialize the list of Walsh averages as empty.",
        codeLineNumber: 1,
        layout: "array",
        meta: { values: values.length, pairs: 0, median: 0 },
    };
    step += 1;

    for (let i = 0; i < values.length; i += 1) {
        for (let j = i; j < values.length; j += 1) {
            const average = ((values[i] ?? 0) + (values[j] ?? 0)) / 2;
            yield {
                stepNumber: step,
                entities: makeBars(averages, "comparing"),
                edges: [],
                description: `Average the pair (${i}, ${j}): (${(values[i] ?? 0).toFixed(2)} + ${(values[j] ?? 0).toFixed(2)}) / 2 = ${average.toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { values: values.length, pairs: averages.length, pair: `${i}-${j}`, average, median: 0 },
            };
            step += 1;

            averages.push(average);
            yield {
                stepNumber: step,
                entities: makeBars(averages, "active"),
                edges: [],
                description: `Append the average; the list now holds ${averages.length} Walsh average(s).`,
                codeLineNumber: 3,
                layout: "array",
                meta: { values: values.length, pairs: averages.length, pair: `${i}-${j}`, average, median: 0 },
            };
            step += 1;
        }
    }

    const sorted = averages.slice().sort((a, b) => a - b);
    const estimate = median(sorted);
    yield {
        stepNumber: step,
        entities: makeBars(sorted, "highlight"),
        edges: [],
        description: `Sort the ${sorted.length} averages; their median is ${estimate.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { values: values.length, pairs: sorted.length, median: estimate, sorted: sorted.slice() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(sorted, "sorted"),
        edges: [],
        description: `Finished: the Hodges-Lehmann estimate is ${estimate.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { values: values.length, pairs: sorted.length, median: estimate, sorted: sorted.slice(), done: true },
    };
}

/** The Hodges-Lehmann module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The mean is pulled around by a single extreme value, while the median of the data ignores how far the extremes are. The Hodges-Lehmann estimator takes a middle road: it forms the average of every pair of observations and then takes the median of those averages. A pair that includes an outlier is only one entry among many, so the estimate stays close to the bulk of the data.",
        invariants: [
            "The number of Walsh averages is n(n+1)/2 for n observations.",
            "Adding a constant c to every observation adds exactly c to every Walsh average and to the estimate.",
            "The estimate is the median of the pairwise averages, so at least half of them lie on either side.",
        ],
        correctness:
            "For a sample from a distribution symmetric about theta, the Walsh averages are symmetric about theta, so their median is an unbiased estimate of theta. The median is also the value that minimizes the sum of absolute deviations of the averages, which gives the estimator its robustness. Sorting the full list and taking the middle element (or the mean of the two middle elements) is exactly the median by definition.",
        complexityRationale:
            "There are n(n+1)/2 pairs, so building the list takes quadratic time and space. Sorting it costs O(n^2 log n) time, which dominates the cost of the pair loop.",
        uses: [
            "Robust location estimation with outliers present",
            "The point estimate paired with the Wilcoxon signed-rank test",
            "Comparing two samples through pairwise differences",
        ],
        references: [
            "Hodges and Lehmann, Estimates of Location Based on Rank Tests, Annals of Mathematical Statistics, 1963",
            "Hollander and Wolfe, Nonparametric Statistical Methods, Chapter 3",
        ],
        workedExample:
            "For the values 1, 2, and 10 the Walsh averages are 1, 1.5, 5.5, 2, 6, and 10. Sorted they are 1, 1.5, 2, 5.5, 6, 10, and the median of the six entries is (2 + 5.5)/2 = 3.75, much closer to the bulk than the mean of 4.33.",
    },
    id: "hodges-lehmann-estimator",
    name: "Hodges-Lehmann Estimator",
    category: "statistics-probability",
    complexity: { time: "O(n^2 log n)", space: "O(n^2)" },
    defaultInput: { values: [3.1, 2.4, 7.9, 3.5, 2.8, 4.2] },
    visualType: "array",
    run,
    pseudocode: [
        "read the sample values",
        "initialize the list of Walsh averages",
        "for each pair i <= j: compute (x_i + x_j) / 2",
        "append the average to the list",
        "sort the list and take the median",
        "done: report the estimate",
    ],
};

export default module;
