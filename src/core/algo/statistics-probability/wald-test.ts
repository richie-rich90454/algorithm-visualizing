/**
 * wald-test.ts - Wald Test for a Binomial Proportion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Wald test asks how far an estimate sits from a hypothesized value in
 * units of its own standard error. For a binomial proportion the estimate is
 * p hat = k / n and the standard error is sqrt(p hat (1 - p hat) / n). The
 * ratio z = (p hat - p0) / SE is approximately standard normal under the null,
 * so its square is approximately chi-square with one degree of freedom. Unlike
 * the score test, the Wald test evaluates the variance at the estimate rather
 * than at the null value; unlike the likelihood ratio test, it needs only the
 * estimate and its standard error.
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
 *   - A six-row table reveals the estimate, null value, standard error,
 *     z statistic, Wald statistic, and p-value one row at a time.
 *   - The current row is highlighted and finished rows are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Standard normal CDF through the Abramowitz and Stegun erf approximation. */
function normalCdf(z: number): number {
    const x = z / Math.SQRT2;
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    return 0.5 * (1 + sign * (1 - poly * Math.exp(-ax * ax)));
}

const ROW_LABELS = ["estimate p hat", "null p0", "standard error", "z statistic", "Wald W", "p-value"];

function cell(row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: col,
        y: row,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function makeCells(values: number[], revealed: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    ROW_LABELS.forEach((name, row) => {
        const state: EntityState =
            row < revealed ? "sorted" : row === revealed ? "comparing" : "idle";
        cells.push(cell(row, 0, name, 0, state));
        cells.push(
            cell(
                row,
                1,
                row < revealed ? (values[row] ?? 0).toFixed(5) : "?",
                row < revealed ? (values[row] ?? 0) : 0,
                state,
            ),
        );
    });
    return cells;
}

/** The Wald test generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            successes?: number;
            trials?: number;
            nullProportion?: number;
        } | null
    ) ?? {};
    const n = Math.max(1, Math.floor(Number(task.trials ?? 40)) || 40);
    const k = Math.min(n, Math.max(0, Math.floor(Number(task.successes ?? 14)) || 0));
    const p0 = Math.min(0.999, Math.max(0.001, Number(task.nullProportion ?? 0.25) || 0.25));

    const phat = k / n;
    const clipped = Math.min(1 - 1e-12, Math.max(1e-12, phat));
    const se = Math.sqrt((clipped * (1 - clipped)) / n);
    const z = (phat - p0) / se;
    const wald = z * z;
    const pValue = Math.min(1, 2 * (1 - normalCdf(Math.abs(z))));
    const values = [phat, p0, se, z, wald, pValue];

    for (let revealed = 0; revealed < ROW_LABELS.length; revealed += 1) {
        yield {
            stepNumber: revealed,
            entities: makeCells(values, revealed),
            edges: [],
            description:
                revealed === 0
                    ? `Start from ${k} successes in ${n} trials and a null proportion of ${p0}.`
                    : `Row ${revealed} reveals ${ROW_LABELS[revealed]} = ${(values[revealed] ?? 0).toFixed(5)}.`,
            codeLineNumber: revealed,
            layout: "grid",
            meta: {
                successes: k,
                trials: n,
                nullProportion: p0,
                phat,
                se,
                z,
                wald,
                pValue,
                revealed,
                rows: ROW_LABELS.length,
                cols: 2,
                values: [...values],
            },
        };
    }

    yield {
        stepNumber: ROW_LABELS.length,
        entities: makeCells(values, ROW_LABELS.length),
        edges: [],
        description: `Done: Wald W = ${wald.toFixed(4)} with p-value ${pValue.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            successes: k,
            trials: n,
            nullProportion: p0,
            phat,
            se,
            z,
            wald,
            pValue,
            revealed: ROW_LABELS.length,
            rows: ROW_LABELS.length,
            cols: 2,
            values: [...values],
            complete: true,
        },
    };
}

/** The Wald test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An estimate is only meaningful next to its uncertainty. The Wald test measures the gap between the estimate and a claimed value in standard errors: a gap of two standard errors is suspicious, and a gap of one is not. Squaring the standardized gap turns it into a chi-square statistic with one degree of freedom, whose upper tail is the p-value. The test is simple because it uses the estimate's own variance, which is also its weakness when the estimate is near zero or one.",
        invariants: [
            "The Wald statistic equals the square of the z statistic.",
            "For a binomial proportion the standard error shrinks as the sample size grows.",
            "The p-value is the upper tail probability of chi-square with one degree of freedom.",
        ],
        correctness:
            "By the central limit theorem, the standardized proportion converges in distribution to a standard normal under the null. The continuous mapping theorem then gives convergence of its square to chi-square with one degree of freedom. The p-value is the probability that such a variable exceeds the observed statistic, so it is asymptotically uniform under the null.",
        complexityRationale:
            "The test needs a handful of arithmetic operations and one normal CDF evaluation, so time and space are both O(1). The visualization stores a constant-size table.",
        uses: [
            "Reporting a coefficient with its standard error",
            "Single-proportion hypothesis tests with large samples",
            "Quick confidence intervals for survey estimates",
        ],
        references: [
            "Wald, Tests of Statistical Hypotheses Concerning Several Parameters when the Number of Observations is Large, Transactions of the AMS, 1943",
            "Agresti, Categorical Data Analysis, Section 1.4",
        ],
        workedExample:
            "With 14 successes in 40 trials, p hat is 0.35. Against p0 = 0.25 the standard error is sqrt(0.35 * 0.65 / 40) = 0.0754, so z = 0.10 / 0.0754 = 1.326 and W = 1.758. The chi-square upper tail is about 0.185, so the data are consistent with the null at the usual 5 percent level.",
    },
    id: "wald-test",
    name: "Wald Test",
    category: "statistics-probability",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { successes: 14, trials: 40, nullProportion: 0.25 },
    visualType: "grid",
    run,
    pseudocode: [
        "read successes k, trials n, and the null proportion p0",
        "estimate p hat = k / n",
        "estimate the standard error sqrt(p hat (1 - p hat) / n)",
        "form z = (p hat - p0) / SE",
        "square it to get the Wald statistic W = z squared",
        "compute the p-value as the upper tail of chi-square with one degree of freedom",
        "done: report W and the p-value",
    ],
};

export default module;
