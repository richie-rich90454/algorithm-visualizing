/**
 * cauchy-combination-test.ts - Cauchy Combination of p-values
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When several studies test the same hypothesis, their p-values must be merged
 * into one. Fisher's method and Stouffer's method are sensitive to dependence
 * between the tests. The Cauchy combination transforms each p-value into a
 * Cauchy variate with tan(pi (1/2 - p)), takes a weighted average, and maps the
 * result back through the Cauchy survival function. Because the Cauchy tail is
 * heavy, the combined p-value stays valid under arbitrary dependence as the
 * individual p-values become small.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m) for m p-values
 *   Space: O(m) for the transformed terms
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per input p-value, plus a final bar for the combined p-value.
 *   - The p-value being transformed is yellow; the combined bar is green.
 *   - meta carries the terms, the total T, the combined p, and the verdict.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Clamp a number to the closed unit interval. */
function clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
}

/** One bar per input p-value plus the combined result. */
function makeBars(
    pValues: number[],
    combined: number,
    active: number,
    done: boolean,
): VisualEntity[] {
    const bars: VisualEntity[] = pValues.map((value, index) => {
        const state: EntityState = done ? "sorted" : index === active ? "comparing" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar",
            label: `p${index + 1}: ${value.toFixed(3)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, p: value },
        };
    });
    bars.push({
        id: "bar-combined",
        type: "bar",
        label: `combined: ${combined.toFixed(4)}`,
        value: combined,
        state: done ? "sorted" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: pValues.length, p: combined },
    });
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pValues?: number[]; weights?: number[]; alpha?: number } | null) ?? {};
    const raw = Array.isArray(task.pValues)
        ? task.pValues
              .slice(0, 500)
              .map((value) => Number(value))
              .filter((value) => Number.isFinite(value))
        : [];
    const pValues = (raw.length > 0 ? raw : [0.01, 0.04, 0.2, 0.5]).map((value) =>
        Math.min(1 - 1e-12, Math.max(1e-12, value)),
    );
    const m = pValues.length;
    const rawWeights = Array.isArray(task.weights)
        ? task.weights
              .map((value) => Math.max(0, Number(value)))
              .filter((value) => Number.isFinite(value))
        : [];
    const candidateWeights =
        rawWeights.length === m && rawWeights.some((value) => value > 0)
            ? rawWeights
            : new Array<number>(m).fill(1);
    const weightSum = candidateWeights.reduce((sum, value) => sum + value, 0);
    const weights = candidateWeights.map((value) => value / weightSum);
    const alpha = typeof task.alpha === "number" ? task.alpha : 0.05;

    const terms = pValues.map(
        (value, index) => weights[index]! * Math.tan((0.5 - value) * Math.PI),
    );
    const total = terms.reduce((sum, value) => sum + value, 0);
    const rawCombined = 0.5 - Math.atan(total) / Math.PI;
    const combined = clamp01(rawCombined);
    const reject = combined < alpha;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(pValues, 0, -1, false),
        edges: [],
        description: `Combining ${m} p-values with normalized weights ${weights.map((w) => w.toFixed(3)).join(", ")}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            m,
            weights,
            terms: [],
            total: 0,
            rawCombined: 0,
            combined: 0,
            alpha,
            reject: false,
        },
    };
    step += 1;

    for (let i = 0; i < m; i += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(pValues, 0, i, false),
            edges: [],
            description: `p${i + 1} = ${pValues[i]!.toFixed(4)} maps to tan(${((0.5 - pValues[i]!) * Math.PI).toFixed(4)}) = ${Math.tan((0.5 - pValues[i]!) * Math.PI).toFixed(4)}, weighted to ${terms[i]!.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                m,
                weights,
                terms: terms.slice(0, i + 1),
                total: 0,
                rawCombined: 0,
                combined: 0,
                alpha,
                reject: false,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(pValues, 0, -1, false),
        edges: [],
        description: `Weighted Cauchy sum T = ${total.toFixed(6)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { m, weights, terms, total, rawCombined: 0, combined: 0, alpha, reject: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(pValues, clamp01(rawCombined), -1, false),
        edges: [],
        description: `Mapping back: 0.5 - atan(${total.toFixed(4)}) / pi = ${rawCombined.toFixed(6)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { m, weights, terms, total, rawCombined, combined: 0, alpha, reject: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(pValues, combined, -1, false),
        edges: [],
        description: `Clipping to the unit interval gives a combined p-value of ${combined.toFixed(6)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { m, weights, terms, total, rawCombined, combined, alpha, reject: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(pValues, combined, -1, true),
        edges: [],
        description: `Combined p = ${combined.toFixed(6)}; ${reject ? "reject" : "do not reject"} the null at level ${alpha}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { m, weights, terms, total, rawCombined, combined, alpha, reject },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each p-value is turned into a number that blows up quickly as the p-value approaches zero, then the numbers are averaged and turned back into a p-value. Averaging in this heavy-tailed space means one very small p-value cannot be diluted away by many unremarkable ones, and the result stays trustworthy even when the tests are correlated.",
        invariants: [
            "With a single p-value the combined value equals that p-value.",
            "When every p-value equals p0, the combined value equals p0 as well.",
            "Scaling all weights by a positive constant leaves the combined p-value unchanged.",
            "The combined p-value lies in the unit interval.",
        ],
        correctness:
            "The transformation tan(pi (1/2 - p)) maps a uniform p-value to a standard Cauchy variate, because the Cauchy survival function at t is 1/2 - arctan(t)/pi. A weighted sum of Cauchy variables is again Cauchy when the weights sum to one in the independent case, and the approximation remains accurate in the far tail under arbitrary dependence. Applying the survival function to the observed sum therefore yields a p-value that is approximately uniform under the null, which is exactly the quantity reported.",
        complexityRationale:
            "Each p-value needs one tangent and one multiply-add, so the loop is linear in m. The transformed terms are kept for display, using O(m) space.",
        uses: [
            "Meta-analysis of several studies with unknown dependence",
            "Combining p-values from correlated genome-wide tests",
            "Aggregating evidence across models or data splits",
        ],
        references: [
            "Liu and Xie, Cauchy Combination Test: A Powerful Test with Analytic p-Value Calculation under Arbitrary Dependency Structures, JASA, 2020",
            "Fisher, Statistical Methods for Research Workers, 1925 (for comparison)",
        ],
        workedExample:
            "Four equal-weighted p-values 0.01, 0.04, 0.2, and 0.5 map to tangents about 31.8, 7.9, 1.38, and 0. Their average is about 10.3, and 0.5 - arctan(10.3)/pi is about 0.031, so the combined test rejects at 0.05 even though two of the inputs are not significant.",
    },
    id: "cauchy-combination-test",
    name: "Cauchy Combination Test",
    category: "statistics-probability",
    complexity: { time: "O(m)", space: "O(m)" },
    defaultInput: { pValues: [0.01, 0.04, 0.2, 0.5], weights: [1, 1, 1, 1], alpha: 0.05 },
    visualType: "array",
    run,
    pseudocode: [
        "read the m p-values and their weights",
        "for each p-value compute tan of pi times one half minus p",
        "accumulate the weighted sum T",
        "map T back with one half minus arctan(T) over pi",
        "clip the combined p-value to the unit interval",
        "done: report the combined p and the rejection at level alpha",
    ],
};

export default module;
