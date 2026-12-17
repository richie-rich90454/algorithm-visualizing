/**
 * odds-ratio.ts - Two-by-Two Odds Ratio with Woolf Confidence Interval
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * From a two-by-two table of exposure and outcome counts, the odds ratio
 * compares the odds of the outcome among the exposed with the odds among the
 * unexposed. It is the standard effect measure for case-control studies and
 * for logistic regression coefficients. The Woolf interval works on the log
 * scale, where the estimate is approximately normal, and exponentiates back.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A two-by-two grid holds the cell counts a, b, c, d.
 *   - Cells involved in the current quantity are highlighted.
 *   - Meta records the odds, the log standard error, and the interval.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Inverse standard normal CDF (Acklam's rational approximation, error below 1e-9). */
function inverseNormal(p: number): number {
    const a = [
        -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269,
        -30.66479806614716, 2.506628277459239,
    ];
    const b = [
        -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
        -13.28068155288572,
    ];
    const c = [
        -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734,
        4.374664141464968, 2.938163982698783,
    ];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const low = 0.02425;
    if (p < low || p > 1 - low) {
        const tail = p < low ? p : 1 - p;
        const q = Math.sqrt(-2 * Math.log(tail));
        const ratio =
            (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
            ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1);
        return p < low ? ratio : -ratio;
    }
    const q = p - 0.5;
    const r = q * q;
    return (
        ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) /
        (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1)
    );
}

/** The four cells of the table with an optional highlight. */
function makeCells(counts: number[], active: number[]): VisualEntity[] {
    return counts.map((value, index) => {
        let state: EntityState = "idle";
        if (active.includes(index)) {
            state = "highlight";
        } else if (active.length > 0) {
            state = "visited";
        }
        return {
            id: `cell-${index}`,
            type: "cell",
            label: value.toFixed(1),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, row: index < 2 ? 0 : 1, col: index % 2, count: value },
        };
    });
}

/** The odds ratio generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { a?: number; b?: number; c?: number; d?: number; confidence?: number } | null) ??
        {};
    const raw = [
        typeof task.a === "number" ? task.a : 40,
        typeof task.b === "number" ? task.b : 60,
        typeof task.c === "number" ? task.c : 20,
        typeof task.d === "number" ? task.d : 80,
    ].map((value) => Math.max(0, value));
    const confidence =
        typeof task.confidence === "number"
            ? Math.min(0.999, Math.max(0.5, task.confidence))
            : 0.95;
    const z = inverseNormal(0.5 + confidence / 2);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(raw, []),
        edges: [],
        description: `Read the two-by-two table: a = ${raw[0]}, b = ${raw[1]}, c = ${raw[2]}, d = ${raw[3]}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 2, cols: 2, a: raw[0], b: raw[1], c: raw[2], d: raw[3], confidence },
    };
    step += 1;

    const hasZero = raw.some((value) => value === 0);
    const counts = hasZero ? raw.map((value) => value + 0.5) : [...raw];
    const a = counts[0] ?? 0.5;
    const b = counts[1] ?? 0.5;
    const c = counts[2] ?? 0.5;
    const d = counts[3] ?? 0.5;
    yield {
        stepNumber: step,
        entities: makeCells(counts, hasZero ? [0, 1, 2, 3] : []),
        edges: [],
        description: hasZero
            ? `A zero cell was present, so add 0.5 to every cell: [${counts.join(", ")}].`
            : "No zero cell, so the counts are used unchanged.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: 2, cols: 2, a, b, c, d, corrected: hasZero },
    };
    step += 1;

    const oddsExposed = b > 0 ? a / b : Number.POSITIVE_INFINITY;
    yield {
        stepNumber: step,
        entities: makeCells(counts, [0, 1]),
        edges: [],
        description: `Odds of the outcome among the exposed = a / b = ${oddsExposed.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { rows: 2, cols: 2, oddsExposed: Number.isFinite(oddsExposed) ? oddsExposed : -1 },
    };
    step += 1;

    const oddsUnexposed = d > 0 ? c / d : Number.POSITIVE_INFINITY;
    yield {
        stepNumber: step,
        entities: makeCells(counts, [2, 3]),
        edges: [],
        description: `Odds of the outcome among the unexposed = c / d = ${oddsUnexposed.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: {
            rows: 2,
            cols: 2,
            oddsUnexposed: Number.isFinite(oddsUnexposed) ? oddsUnexposed : -1,
        },
    };
    step += 1;

    const oddsRatio = (a * d) / (b * c);
    const logOddsRatio = Math.log(oddsRatio);
    yield {
        stepNumber: step,
        entities: makeCells(counts, [0, 1, 2, 3]),
        edges: [],
        description: `Odds ratio = (a d) / (b c) = ${oddsRatio.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows: 2, cols: 2, oddsRatio, logOddsRatio },
    };
    step += 1;

    const se = Math.sqrt(1 / a + 1 / b + 1 / c + 1 / d);
    yield {
        stepNumber: step,
        entities: makeCells(counts, [0, 1, 2, 3]),
        edges: [],
        description: `Standard error of log odds ratio = ${se.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: 2, cols: 2, se },
    };
    step += 1;

    const lower = Math.exp(logOddsRatio - z * se);
    const upper = Math.exp(logOddsRatio + z * se);
    const excludesOne = lower > 1 || upper < 1;
    yield {
        stepNumber: step,
        entities: makeCells(counts, [0, 1, 2, 3]),
        edges: [],
        description: `${(confidence * 100).toFixed(0)} percent interval: [${lower.toFixed(4)}, ${upper.toFixed(4)}].`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { rows: 2, cols: 2, lower, upper, excludesOne },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(counts, []),
        edges: [],
        description: `Done: odds ratio ${oddsRatio.toFixed(4)} with interval [${lower.toFixed(4)}, ${upper.toFixed(4)}]; the interval ${excludesOne ? "excludes" : "contains"} one.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            rows: 2,
            cols: 2,
            oddsRatio,
            logOddsRatio,
            se,
            lower,
            upper,
            excludesOne,
            done: true,
        },
    };
}

/** The odds ratio module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The odds of an outcome is the number of events divided by the number of non-events. Comparing the odds for exposed and unexposed groups gives a ratio that is one when exposure carries no information, above one when exposure raises the odds, and below one when it lowers them. Working on the log scale makes the estimate roughly symmetric and normal, which is what makes the confidence interval simple.",
        invariants: [
            "The odds ratio is positive and equals (a d) / (b c).",
            "Swapping exposure and outcome leaves the odds ratio unchanged.",
            "The confidence interval contains the point estimate on the odds scale.",
        ],
        correctness:
            "The exposed odds is a / b and the unexposed odds is c / d, so their ratio is (a d) / (b c) exactly. The delta method gives the variance of the log odds ratio as the sum of reciprocal cell counts, because each log count contributes its own independent variance 1 / count. Exponentiating the symmetric normal interval for the log odds ratio yields the reported interval, which is valid for large cell counts.",
        complexityRationale:
            "The table has four fixed entries and every quantity is a constant number of arithmetic operations, so both time and space are constant. Adding half to zero cells changes the values but not the cost.",
        uses: [
            "Reporting effect size in case-control epidemiological studies",
            "Interpreting coefficients from logistic regression",
            "Summarizing outcomes in clinical trials and meta-analysis",
        ],
        references: [
            "Woolf, On Estimating the Relation Between Blood Group and Disease, Annals of Human Genetics 1955",
            "Agresti, Categorical Data Analysis, for odds ratios and their intervals",
        ],
        workedExample:
            "With 40 exposed cases, 60 exposed non-cases, 20 unexposed cases, and 80 unexposed non-cases, the odds ratio is (40 * 80) / (60 * 20) = 2.667. The log standard error is about 0.323, so the 95 percent interval is roughly [1.416, 5.020], which excludes one and suggests a real positive association.",
    },
    id: "odds-ratio",
    name: "Odds Ratio (Woolf Interval)",
    category: "statistics-probability",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { a: 40, b: 60, c: 20, d: 80, confidence: 0.95 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the two-by-two counts a, b, c, d",
        "if any cell is zero, add one half to every cell",
        "odds of the outcome among the exposed = a / b",
        "odds of the outcome among the unexposed = c / d",
        "odds ratio = exposed odds divided by unexposed odds",
        "standard error of log odds ratio = square root of 1/a + 1/b + 1/c + 1/d",
        "confidence interval = exp(log odds ratio plus or minus z times the standard error)",
        "done: report the odds ratio, its interval, and whether the interval excludes one",
    ],
};

export default module;
