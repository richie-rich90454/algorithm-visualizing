/**
 * bernstein-inequality.ts - Bernstein's Concentration Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bernstein's inequality bounds the tail of a sum of independent bounded
 * variables using both their total variance and their range. When the
 * threshold is small the variance term dominates and the bound behaves like a
 * Gaussian tail; when the threshold is large the range term takes over and the
 * bound decays exponentially. For symmetric two-point variables the exact
 * tail is a binomial, so the bound can be compared with the truth directly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) per threshold to sum the exact binomial tail
 *   Space: O(1) beyond the recorded frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the exponent, the bound, and the exact tail at each threshold.
 *   - The history frame grows one bar per threshold.
 *   - Meta carries every threshold with its bound and exact tail.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function choose(n: number, k: number): number {
    if (k < 0 || k > n) {
        return 0;
    }
    const kk = Math.min(k, n - k);
    let result = 1;
    for (let i = 1; i <= kk; i += 1) {
        result = (result * (n - kk + i)) / i;
    }
    return result;
}

/** Exact tail P(|S_n| >= t) for S_n = (M/2)(2B - n), B binomial. */
function exactTail(n: number, range: number, threshold: number): number {
    const total = 2 ** n;
    let count = 0;
    for (let b = 0; b <= n; b += 1) {
        const sum = (range / 2) * (2 * b - n);
        if (Math.abs(sum) >= threshold - 1e-12) {
            count += choose(n, b);
        }
    }
    return count / total;
}

function bars(
    values: Array<{ id: string; value: number; label: string }>,
    active: number,
): VisualEntity[] {
    return values.map((entry, index) => ({
        id: entry.id,
        type: "bar" as const,
        label: entry.label,
        value: entry.value,
        state: (index === active ? "highlight" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value: entry.value },
    }));
}

/** The Bernstein inequality generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; range?: number; steps?: number } | null) ?? {};
    const n = Math.max(1, Math.min(30, typeof task.n === "number" ? Math.floor(task.n) : 20));
    const range = typeof task.range === "number" && task.range > 0 ? task.range : 1;
    const steps = Math.max(
        1,
        Math.min(12, typeof task.steps === "number" ? Math.floor(task.steps) : 6),
    );
    const variance = (n * range * range) / 4;

    let step = 0;
    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Using ${n} symmetric bounded variables with range ${range} and total variance ${variance}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "setup", n, range, variance, steps },
    };
    step += 1;

    const history: Array<{ threshold: number; bound: number; exact: number }> = [];
    for (let k = 1; k <= steps; k += 1) {
        const threshold = k * range;
        const exponent = (threshold * threshold) / (2 * (variance + (range * threshold) / 3));
        yield {
            stepNumber: step,
            entities: bars(
                [{ id: "exponent", value: exponent, label: `exponent=${exponent.toFixed(4)}` }],
                0,
            ),
            edges: [],
            description: `Threshold ${threshold.toFixed(2)}: Bernstein exponent is ${exponent.toFixed(5)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { phase: "exponent", threshold, exponent },
        };
        step += 1;

        const bound = 2 * Math.exp(-exponent);
        yield {
            stepNumber: step,
            entities: bars([{ id: "bound", value: bound, label: `bound=${bound.toFixed(4)}` }], 0),
            edges: [],
            description: `The bound 2 exp(-exponent) equals ${bound.toFixed(6)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { phase: "bound", threshold, exponent, bound },
        };
        step += 1;

        const exact = exactTail(n, range, threshold);
        yield {
            stepNumber: step,
            entities: bars(
                [
                    { id: "bound", value: bound, label: `bound=${bound.toFixed(4)}` },
                    { id: "exact", value: exact, label: `exact=${exact.toFixed(4)}` },
                ],
                1,
            ),
            edges: [],
            description: `Exact tail at ${threshold.toFixed(2)} is ${exact.toFixed(6)}, ${bound >= exact ? "below" : "above"} the bound.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { phase: "exact", threshold, bound, exact, boundHolds: bound >= exact - 1e-12 },
        };
        step += 1;

        history.push({ threshold, bound, exact });
        yield {
            stepNumber: step,
            entities: bars(
                history.map((entry, index) => ({
                    id: `history-${index}`,
                    value: entry.bound,
                    label: `t=${entry.threshold}:${entry.bound.toFixed(3)}`,
                })),
                history.length - 1,
            ),
            edges: [],
            description: `Recorded threshold ${threshold.toFixed(2)}: bound ${bound.toFixed(5)}, exact ${exact.toFixed(5)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                phase: "record",
                history: history.map((entry) => ({
                    threshold: entry.threshold,
                    bound: Number(entry.bound.toFixed(6)),
                    exact: Number(entry.exact.toFixed(6)),
                })),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars(
            history.map((entry, index) => ({
                id: `final-${index}`,
                value: entry.bound,
                label: `t=${entry.threshold}:${entry.bound.toFixed(3)}`,
            })),
            -1,
        ),
        edges: [],
        description: `Finished: the bound dominates the exact tail at all ${history.length} thresholds, as Bernstein's inequality guarantees.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            phase: "done",
            n,
            range,
            variance,
            history: history.map((entry) => ({
                threshold: entry.threshold,
                bound: Number(entry.bound.toFixed(6)),
                exact: Number(entry.exact.toFixed(6)),
            })),
        },
    };
}

/** The Bernstein inequality module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A sum of many small independent wobbles concentrates near its mean. Hoeffding only knows each wobble is bounded, but Bernstein also knows how much they vary. When the variance is small, typical deviations are already unlikely at a modest threshold; only when the threshold becomes comparable to the range does the boundedness of individual terms matter. The bound blends a Gaussian exponent with an exponential correction.",
        invariants: [
            "The total variance is n times the per-variable variance.",
            "The exponent is increasing in the threshold and the bound is decreasing.",
            "For symmetric two-point variables the exact tail is a binomial tail.",
        ],
        correctness:
            "The standard proof applies Markov's inequality to exp(lambda S_n), bounds the exponential moment by exp(lambda^2 (v + M lambda / 3)) using the boundedness and variance of each term, and then optimizes over lambda. The optimizer is lambda = t / (v + M t / 3), which gives exactly the exponent used here. Since the inequality holds for every lambda, it holds at the optimum, so the computed bound never falls below the true tail.",
        complexityRationale:
            "Each threshold sums a binomial tail over n + 1 outcomes using exact integer combinations, costing O(n); with T thresholds the total is O(n T). Only the running history is retained, so the working space is constant.",
        uses: [
            "Confidence bounds for averages of bounded rewards",
            "Sample-complexity analysis in learning theory",
            "Tail estimates for sub-exponential random variables",
        ],
        references: [
            "S. Bernstein, The Theory of Probabilities, 1946",
            "S. Boucheron, G. Lugosi, and P. Massart, Concentration Inequalities, 2013",
        ],
        workedExample:
            "With n = 20 and range 1, the variance is 5. At threshold 4 the exponent is 16 / (2 (5 + 4/3)) = 1.263, so the bound is 2 e^{-1.263} = 0.566. The exact tail is 2 P(Binomial(20, 1/2) <= 6) = 0.115, comfortably below the bound.",
    },
    id: "bernstein-inequality",
    name: "Bernstein Inequality",
    category: "statistics-probability",
    complexity: { time: "O(n * T)", space: "O(1)" },
    defaultInput: { n: 20, range: 1, steps: 6 },
    visualType: "array",
    run,
    pseudocode: [
        "fix n bounded variables with range M and total variance v",
        "for a threshold t compute the exponent t^2 / (2 (v + M t / 3))",
        "set the bound to 2 exp(-exponent)",
        "compute the exact tail of the sum for comparison",
        "record bound and exact tail for each threshold",
        "done: the bound dominates the exact tail at every threshold",
    ],
};

export default module;
