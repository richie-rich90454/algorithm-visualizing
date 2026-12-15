/**
 * stuart-maxwell-test.ts - Stuart-Maxwell Test for Marginal Homogeneity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Matched categorical data arrive as a square table: n_ij counts the subjects
 * whose first rating was category i and second rating was category j. Under
 * marginal homogeneity the row and column totals agree, so each difference
 * d_i = n_i. - n_.i should hover around zero. The test stacks the first r - 1
 * differences, forms their covariance matrix V, and evaluates d' V^-1 d, which
 * follows a chi-square law with r - 1 degrees of freedom. For a two-by-two
 * table it collapses to the McNemar test.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r^3) to invert the (r - 1) by (r - 1) covariance matrix
 *   Space: O(r^2) for the table and covariance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The square table of counts is drawn as a grid of cells.
 *   - Later frames expose the totals, the difference vector, the covariance
 *     matrix, its inverse, and the final quadratic-form statistic.
 *   - Meta records every intermediate value and the chi-square decision.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_TABLE = [
    [20, 5, 3],
    [8, 15, 4],
    [2, 6, 18],
];

/** Critical chi-square values at the five percent level for 1 to 3 df. */
const CRITICAL_05 = [3.841, 5.991, 7.815];

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/** Draw a matrix of numbers as grid cells under an id prefix. */
function matrixCells(prefix: string, values: number[][], state: EntityState): VisualEntity[] {
    const entities: VisualEntity[] = [];
    values.forEach((row, r) => {
        row.forEach((value, c) => {
            entities.push({
                id: `${prefix}-${r}-${c}`,
                type: "cell",
                label: value.toFixed(3),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return entities;
}

/** Invert a small square matrix with Gauss-Jordan elimination and pivoting. */
function invert(matrix: number[][]): number[][] {
    const size = matrix.length;
    const work = matrix.map((row, r) => [
        ...row.map((value) => value),
        ...Array.from({ length: size }, (_, c) => (r === c ? 1 : 0)),
    ]);
    for (let col = 0; col < size; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < size; row += 1) {
            if (Math.abs(work[row]?.[col] ?? 0) > Math.abs(work[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const pivotRow = work[pivot];
        const currentRow = work[col];
        if (pivotRow === undefined || currentRow === undefined) {
            continue;
        }
        work[pivot] = currentRow;
        work[col] = pivotRow;
        const pivotValue = pivotRow[col] ?? 0;
        if (Math.abs(pivotValue) < 1e-12) {
            continue;
        }
        work[col] = pivotRow.map((value) => value / pivotValue);
        for (let row = 0; row < size; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = work[row]?.[col] ?? 0;
            const target = work[row];
            const source = work[col];
            if (target === undefined || source === undefined) {
                continue;
            }
            work[row] = target.map((value, index) => value - factor * (source[index] ?? 0));
        }
    }
    return work.map((row) => row.slice(size));
}

/** The Stuart-Maxwell generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { table?: number[][] } | null) ?? {};
    const raw = Array.isArray(task.table) && task.table.length >= 2 ? task.table : DEFAULT_TABLE;
    const r = Math.max(2, Math.min(5, raw.length));
    const table = Array.from({ length: r }, (_, row) =>
        Array.from({ length: r }, (_, col) => {
            const value = raw[row]?.[col];
            return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
        }),
    );

    const rowTotals = table.map((row) => row.reduce((sum, value) => sum + value, 0));
    const colTotals = Array.from({ length: r }, (_, col) =>
        table.reduce((sum, row) => sum + (row[col] ?? 0), 0),
    );
    const diff = Array.from({ length: r - 1 }, (_, i) => (rowTotals[i] ?? 0) - (colTotals[i] ?? 0));
    const covariance = Array.from({ length: r - 1 }, (_, i) =>
        Array.from({ length: r - 1 }, (_, j) => {
            if (i === j) {
                return (rowTotals[i] ?? 0) + (colTotals[i] ?? 0) - 2 * (table[i]?.[i] ?? 0);
            }
            return -((table[i]?.[j] ?? 0) + (table[j]?.[i] ?? 0));
        }),
    );
    const inverse = invert(covariance);
    let statistic = 0;
    for (let i = 0; i < diff.length; i += 1) {
        for (let j = 0; j < diff.length; j += 1) {
            statistic += (diff[i] ?? 0) * (inverse[i]?.[j] ?? 0) * (diff[j] ?? 0);
        }
    }
    statistic = Math.max(0, statistic);
    const df = r - 1;
    const critical = CRITICAL_05[df - 1] ?? CRITICAL_05[CRITICAL_05.length - 1] ?? 0;
    const reject = statistic > critical;

    const baseMeta = { r, df, critical, reject };
    let step = 0;

    yield {
        stepNumber: step,
        entities: table.flatMap((row, rowIndex) =>
            row.map((count, colIndex) => cell(rowIndex, colIndex, String(count), count, "idle")),
        ),
        edges: [],
        description: `Read the ${r} by ${r} table of matched-pair counts.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...baseMeta, phase: "table" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: table.flatMap((row, rowIndex) =>
            row.map((count, colIndex) =>
                cell(
                    rowIndex,
                    colIndex,
                    String(count),
                    count,
                    rowIndex === colIndex ? "comparing" : "idle",
                ),
            ),
        ),
        edges: [],
        description: `Row totals are ${rowTotals.join(", ")} and column totals are ${colTotals.join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...baseMeta, phase: "totals", rowTotals, colTotals },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: diff.map((value, index) =>
            cell(0, index, value.toFixed(2), value, value === 0 ? "sorted" : "comparing"),
        ),
        edges: [],
        description: `The first ${r - 1} row-minus-column differences are ${diff.map((value) => value.toFixed(2)).join(", ")}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...baseMeta, phase: "differences", diff },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: matrixCells("cov", covariance, "comparing"),
        edges: [],
        description: "Build the covariance matrix of the differences from the off-diagonal pair counts.",
        codeLineNumber: 3,
        layout: "matrix",
        meta: { ...baseMeta, phase: "covariance", covariance },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: matrixCells("inv", inverse, "active"),
        edges: [],
        description: "Invert the covariance matrix so the differences can be weighted by their precision.",
        codeLineNumber: 4,
        layout: "matrix",
        meta: { ...baseMeta, phase: "inverse", covariance, inverse },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [cell(0, 0, statistic.toFixed(3), statistic, "pivot")],
        edges: [],
        description: `The quadratic form evaluates to ${statistic.toFixed(3)} on ${df} degree(s) of freedom; the five percent critical value is ${critical.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...baseMeta, phase: "statistic", diff, inverse, statistic },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, `d = ${diff.map((value) => value.toFixed(1)).join(", ")}`, diff[0] ?? 0, "sorted"),
            cell(0, 1, `stat = ${statistic.toFixed(3)}`, statistic, reject ? "error" : "sorted"),
            cell(0, 2, reject ? "reject" : "retain", reject ? 1 : 0, reject ? "error" : "sorted"),
        ],
        edges: [],
        description: reject
            ? "Done: the margins differ significantly, so marginal homogeneity is rejected."
            : "Done: the evidence is consistent with equal margins, so homogeneity is retained.",
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...baseMeta, phase: "done", statistic },
    };
}

/** The Stuart-Maxwell module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When the same subjects are rated twice, the table of first-versus-second categories should be roughly symmetric between margins if the rating scale shifted nobody. Each category's row total is how often it appeared first, and its column total is how often it appeared second. The differences between those totals, weighted by how noisy they are, measure whether the margins moved.",
        invariants: [
            "The differences d_i sum to zero across all r categories, so only r - 1 of them are independent.",
            "The covariance matrix V is symmetric and the quadratic form d' V^-1 d is nonnegative.",
            "For a two-by-two table the statistic equals (n_12 - n_21)^2 / (n_12 + n_21), the McNemar statistic.",
        ],
        correctness:
            "Under the null hypothesis that both margins are equal, each difference has expectation zero. Its covariance follows from the multinomial counts: a diagonal entry is n_i. + n_.i - 2 n_ii, and an off-diagonal entry is -(n_ij + n_ji). Dropping one redundant difference leaves a full-rank vector whose quadratic form is a sum of squared standardized normals, hence chi-square with r - 1 degrees of freedom. The statistic here computes exactly that quadratic form with the computed inverse.",
        complexityRationale:
            "Filling the table and its margins costs O(r^2). Inverting the (r - 1) by (r - 1) covariance matrix dominates at O(r^3), and storage is O(r^2).",
        uses: [
            "Comparing two raters on an ordinal scale",
            "Pre-test and post-test categorical surveys of the same people",
            "Checking whether a treatment shifts the whole distribution of responses",
        ],
        references: [
            "Stuart, A Test for Homogeneity of the Marginal Distributions in a Two-Way Classification, Biometrika, 1955",
            "Maxwell, Comparing the Classification of Subjects by Two Independent Judges, British Journal of Psychiatry, 1970",
            "Agresti, Categorical Data Analysis, 3rd edition, Chapter 11",
        ],
        workedExample:
            "For the two-by-two table [[10, 4], [1, 7]] the difference is 4 - 1 = 3 and its variance is 4 + 1 = 5, so the statistic is 9 / 5 = 1.8 on one degree of freedom. The five percent critical value is 3.841, so the margins do not differ significantly.",
    },
    id: "stuart-maxwell-test",
    name: "Stuart-Maxwell Test",
    category: "statistics-probability",
    complexity: { time: "O(r^3)", space: "O(r^2)" },
    defaultInput: { table: DEFAULT_TABLE },
    visualType: "matrix",
    run,
    pseudocode: [
        "read the r by r table of matched-pair counts",
        "compute each row total and each column total",
        "form the differences d_i = row_i - column_i for i < r",
        "build the covariance matrix V of those differences",
        "invert V and form the quadratic form d' V^-1 d",
        "compare the statistic with chi-square on r - 1 degrees of freedom",
        "done: report marginal homogeneity or its rejection",
    ],
};

export default module;
