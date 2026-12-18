/**
 * cochran-armitage-trend-test.ts - Cochran-Armitage Trend Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Cochran-Armitage test checks whether the proportion of successes in a
 * two-row contingency table changes monotonically with an ordered score.
 * Instead of treating the columns as unordered, it regresses the success count
 * on the column scores and standardizes the result by its exact permutation
 * variance. It is the standard test for a dose-response or linear-by-linear
 * association in a 2 by k table.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k ordered columns
 *   Space: O(1) beyond the displayed frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each table count is a cell laid out in the original 2 by k grid.
 *   - The column currently being scored is highlighted.
 *   - meta carries the trend statistic, its variance, z, and the p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Error function via the Abramowitz and Stegun 7.1.26 approximation. */
function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

/** Standard normal CDF. */
function normalCdf(z: number): number {
    return 0.5 * (1 + erf(z / Math.SQRT2));
}

/** Build the table cells with the active column highlighted. */
function makeCells(table: number[][], scores: number[], activeColumn: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    table.forEach((row, rowIndex) => {
        row.forEach((count, columnIndex) => {
            const state: EntityState = columnIndex === activeColumn ? "highlight" : "idle";
            entities.push({
                id: `cell-${rowIndex}-${columnIndex}`,
                type: "cell",
                label: String(count),
                value: count,
                state,
                x: columnIndex,
                y: rowIndex,
                width: 0,
                height: 0,
                metadata: { row: rowIndex, column: columnIndex, score: scores[columnIndex] ?? 0 },
            });
        });
    });
    return entities;
}

/** The Cochran-Armitage generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { table?: number[][]; scores?: number[] } | null) ?? {};
    const table =
        Array.isArray(task.table) &&
        task.table.length >= 2 &&
        task.table.every((row) => Array.isArray(row))
            ? task.table.map((row) =>
                  row.slice(0, 200).map((value) => (Number.isFinite(value) ? value : 0)),
              )
            : [
                  [12, 18, 25],
                  [38, 32, 20],
              ];
    const columns = Math.min(...table.map((row) => row.length));
    const scores =
        Array.isArray(task.scores) && task.scores.length >= columns
            ? task.scores.slice(0, columns)
            : Array.from({ length: columns }, (_unused, index) => index);

    const successes = table[0]?.slice(0, columns) ?? [];
    const failures = table[1]?.slice(0, columns) ?? [];
    const columnTotals = successes.map((value, index) => value + (failures[index] ?? 0));
    const successTotal = successes.reduce((acc, value) => acc + value, 0);
    const failureTotal = failures.reduce((acc, value) => acc + value, 0);
    const total = successTotal + failureTotal;
    const proportion = total > 0 ? successTotal / total : 0;
    const scoreTotal = columnTotals.reduce(
        (acc, value, index) => acc + value * (scores[index] ?? 0),
        0,
    );
    const meanScore = total > 0 ? scoreTotal / total : 0;
    const scoreSquares = columnTotals.reduce(
        (acc, value, index) => acc + value * Math.pow(scores[index] ?? 0, 2),
        0,
    );

    let statistic = 0;
    let variance = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(table, scores, -1),
        edges: [],
        description: `Cochran-Armitage test on a 2 by ${columns} table with ${total} observations and scores ${scores.join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { statistic, variance, z: 0, pValue: 1, successTotal, failureTotal },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(table, scores, -1),
        edges: [],
        description: `Walk the columns in score order, comparing observed successes with their expected counts.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { statistic, variance, z: 0, pValue: 1, successTotal, failureTotal },
    };
    step += 1;

    for (let column = 0; column < columns; column += 1) {
        const observed = successes[column] ?? 0;
        const columnTotal = columnTotals[column] ?? 0;
        const expected = total > 0 ? (successTotal * columnTotal) / total : 0;
        yield {
            stepNumber: step,
            entities: makeCells(table, scores, column),
            edges: [],
            description: `Column ${column + 1}: observed ${observed}, expected ${expected.toFixed(3)} under independence.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                statistic,
                variance,
                z: 0,
                pValue: 1,
                observed,
                expected,
                columnScore: scores[column] ?? 0,
            },
        };
        step += 1;

        statistic += (scores[column] ?? 0) * (observed - expected);
        yield {
            stepNumber: step,
            entities: makeCells(table, scores, column),
            edges: [],
            description: `Add ${scores[column] ?? 0} times (${observed} - ${expected.toFixed(3)}) to the trend statistic: T = ${statistic.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                statistic,
                variance,
                z: 0,
                pValue: 1,
                observed,
                expected,
                columnScore: scores[column] ?? 0,
            },
        };
        step += 1;
    }

    variance =
        total > 1
            ? proportion *
              (1 - proportion) *
              (total / (total - 1)) *
              (scoreSquares - total * meanScore * meanScore)
            : 0;
    yield {
        stepNumber: step,
        entities: makeCells(table, scores, -1),
        edges: [],
        description: `Permutation variance from the score spread is ${variance.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { statistic, variance, z: 0, pValue: 1, successTotal, failureTotal },
    };
    step += 1;

    const z = variance > 0 ? statistic / Math.sqrt(variance) : 0;
    yield {
        stepNumber: step,
        entities: makeCells(table, scores, -1),
        edges: [],
        description: `Standardize the statistic: z = ${z.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { statistic, variance, z, pValue: 1, successTotal, failureTotal },
    };
    step += 1;

    const pValue = 2 * (1 - normalCdf(Math.abs(z)));
    yield {
        stepNumber: step,
        entities: makeCells(table, scores, -1),
        edges: [],
        description: `Done: two-sided p-value ${pValue.toFixed(4)} for z = ${z.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { statistic, variance, z, pValue, successTotal, failureTotal, done: true },
    };
}

/** The Cochran-Armitage module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When the columns of a table have a natural order, such as dose levels or age bands, ignoring that order wastes power. The trend test asks whether the success rate rises or falls steadily with the column score. It measures the covariance between the score and the success count and divides it by the spread expected if successes were assigned at random within the fixed margins.",
        invariants: [
            "Row and column totals stay fixed, so the test conditions on the observed margins.",
            "The expected success count in a column is the row total times the column total over N.",
            "The variance uses the exact permutation variance of the linear score, not a model-based one.",
        ],
        correctness:
            "Conditional on the margins, the success counts follow a multivariate hypergeometric distribution. The statistic T is a linear combination of those counts, so its mean is zero and its variance is the sum of the hypergeometric variances and covariances, which simplifies to p(1-p) N/(N-1) times the centered score sum of squares. The standardized statistic is asymptotically standard normal by the permutation central limit theorem, giving the two-sided p-value 2(1 - Phi(|z|)).",
        complexityRationale:
            "The table is scanned once to form totals and once to accumulate the statistic, so time is linear in the number of columns. Only a few scalars are retained, so the working space is constant aside from the frame list.",
        uses: [
            "Dose-response analysis in clinical trials",
            "Testing for a trend across ordered exposure groups",
            "Genetic association studies with ordered genotypes",
        ],
        references: [
            "Cochran, Some Methods for Strengthening the Common chi-square Tests, Biometrics, 1954",
            "Armitage, Tests for Linear Trends in Proportions and Frequencies, Biometrics, 1955",
        ],
        workedExample:
            "For successes (12, 18, 25), failures (38, 32, 20), and scores (0, 1, 2), the success proportions are 0.24, 0.36, 0.56. The score-weighted deviation is positive and large, so z is about 2.7 and the two-sided p-value is about 0.007, evidence of an increasing trend.",
    },
    id: "cochran-armitage-trend-test",
    name: "Cochran-Armitage Trend Test",
    category: "statistics-probability",
    complexity: { time: "O(k)", space: "O(1)" },
    defaultInput: {
        table: [
            [12, 18, 25],
            [38, 32, 20],
        ],
        scores: [0, 1, 2],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize row and column totals and the ordered scores",
        "for each column with score s",
        "compute the expected count under independence",
        "add s times (observed minus expected) to the trend statistic",
        "accumulate the variance from the spread of the scores",
        "form z as the statistic divided by its standard deviation",
        "done: report z and the two-sided normal p-value",
    ],
};

export default module;
