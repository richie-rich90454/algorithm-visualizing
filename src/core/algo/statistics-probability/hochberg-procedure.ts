/**
 * hochberg-procedure.ts - Hochberg Step-Up Multiple Testing Procedure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hochberg's procedure controls the family-wise error rate when testing many
 * hypotheses at once. It sorts the p-values from smallest to largest and
 * compares the i-th smallest with alpha / (m + 1 - i). It finds the largest i
 * that passes and rejects every hypothesis up to that index. Because it starts
 * from the largest p-value, it is more powerful than Holm's step-down method
 * whenever the tests are independent or positively dependent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m log m) for m p-values
 *   Space: O(m) for the sorted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each p-value is a bar in its original position.
 *   - The bar under comparison is highlighted, and rejected bars turn green.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Input {
    pValues?: number[];
    alpha?: number;
}

const FALLBACK = [0.03, 0.005, 0.04, 0.01, 0.02];

function makeBars(
    values: number[],
    rejected: Set<number>,
    active: number,
    done: boolean,
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(4),
        value,
        state:
            done && rejected.has(index)
                ? "sorted"
                : index === active
                  ? "comparing"
                  : rejected.has(index)
                    ? "highlight"
                    : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const cleaned = Array.isArray(task.pValues)
        ? task.pValues
              .map((value) => Number(value))
              .filter((value) => Number.isFinite(value) && value >= 0 && value <= 1)
        : [];
    const pValues = cleaned.length >= 2 ? cleaned : FALLBACK;
    const alpha =
        typeof task.alpha === "number" && task.alpha > 0 && task.alpha < 1 ? task.alpha : 0.05;
    const m = pValues.length;
    const order = pValues
        .map((value, index) => ({ value, index }))
        .sort((a, b) => a.value - b.value || a.index - b.index);
    const rejected = new Set<number>();
    let rejectedCount = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(pValues, rejected, -1, false),
        edges: [],
        description: `Read ${m} p-values and the significance level alpha = ${alpha}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { m, alpha, pValues },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(pValues, rejected, -1, false),
        edges: [],
        description: `Sort ascending: ${order.map((entry) => entry.value.toFixed(4)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: {
            sorted: order.map((entry) => entry.value),
            order: order.map((entry) => entry.index),
        },
    };
    step += 1;

    let found = false;
    for (let i = m; i >= 1; i -= 1) {
        const entry = order[i - 1]!;
        const threshold = alpha / (m + 1 - i);
        yield {
            stepNumber: step,
            entities: makeBars(pValues, rejected, entry.index, false),
            edges: [],
            description: `Rank ${i}: p = ${entry.value.toFixed(4)} versus alpha / (m + 1 - i) = ${threshold.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { rank: i, p: entry.value, threshold, passes: entry.value <= threshold },
        };
        step += 1;
        if (entry.value <= threshold) {
            rejectedCount = i;
            found = true;
            break;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(pValues, rejected, -1, false),
        edges: [],
        description: found
            ? `The largest passing rank is ${rejectedCount}, so stop there.`
            : "No rank passes, so no hypothesis can be rejected.",
        codeLineNumber: 3,
        layout: "array",
        meta: { rejectedCount },
    };
    step += 1;

    for (let i = 0; i < rejectedCount; i += 1) {
        rejected.add(order[i]!.index);
    }
    yield {
        stepNumber: step,
        entities: makeBars(pValues, rejected, -1, false),
        edges: [],
        description: `Reject the ${rejectedCount} hypotheses with the smallest p-values.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { rejectedCount, rejected: [...rejected].sort((a, b) => a - b) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(pValues, rejected, -1, true),
        edges: [],
        description: `Done: ${rejectedCount} of ${m} hypotheses are rejected at family-wise error ${alpha}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            rejectedCount,
            rejected: [...rejected].sort((a, b) => a - b),
            familyWiseError: alpha,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Testing many hypotheses at once inflates the chance of a false positive. Bonferroni divides alpha by the number of tests, which is safe but harsh. Hochberg noticed that if the largest p-value already clears the loosest threshold, then every smaller p-value must clear its own stricter threshold too, so the whole family can be rejected at once.",
        invariants: [
            "The sorted p-values are nondecreasing.",
            "The threshold alpha / (m + 1 - i) decreases as the rank i decreases.",
            "Every rejected hypothesis has a p-value no larger than any unrejected one.",
        ],
        correctness:
            "Suppose the procedure rejects ranks 1 through i. For each j at most i, p_(j) is at most p_(i), and p_(i) is at most alpha / (m + 1 - i), which is at most alpha / (m + 1 - j). Each rejected hypothesis therefore satisfies its own Bonferroni-type bound. Under independence or positive dependence the family-wise error rate is at most alpha, which is the guarantee proved by Hochberg and by Benjamini and Yekutieli for the dependent case.",
        complexityRationale:
            "Sorting the m p-values dominates with O(m log m) time, and the single downward scan is O(m). One sorted copy of the input is kept, so space is O(m).",
        uses: [
            "Genomics studies with thousands of simultaneous tests",
            "A/B testing several metrics at once",
            "Any analysis that needs family-wise error control with more power than Bonferroni",
        ],
        references: [
            "Hochberg, A Sharper Bonferroni Procedure for Multiple Tests of Significance, Biometrika, 1988",
            "Holm, A Simple Sequentially Rejective Multiple Test Procedure, Scandinavian Journal of Statistics, 1979",
            "Benjamini and Yekutieli, The Control of the False Discovery Rate in Multiple Testing under Dependency, Annals of Statistics, 2001",
        ],
        workedExample:
            "For p = 0.005, 0.01, 0.02, 0.03, 0.04 with alpha 0.05, the largest p-value 0.04 is compared with 0.05 and passes, so all five hypotheses are rejected. Bonferroni would reject only the two smallest.",
    },
    id: "hochberg-procedure",
    name: "Hochberg Procedure",
    category: "statistics-probability",
    complexity: { time: "O(m log m)", space: "O(m)" },
    defaultInput: { pValues: FALLBACK, alpha: 0.05 },
    visualType: "array",
    run,
    pseudocode: [
        "read m p-values and the significance level alpha",
        "sort the p-values in ascending order",
        "for i from m down to 1: compare p(i) with alpha / (m + 1 - i)",
        "stop at the first rank i where the comparison holds",
        "reject every hypothesis up to that rank",
        "done: report which hypotheses are rejected",
    ],
};

export default module;
