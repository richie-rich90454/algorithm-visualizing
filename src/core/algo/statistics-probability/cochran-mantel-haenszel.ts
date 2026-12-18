/**
 * cochran-mantel-haenszel.ts - Cochran-Mantel-Haenszel Stratified Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When a 2x2 association is measured across several strata, pooling the raw
 * tables can be confounded by how the strata are sized. The Cochran-Mantel-
 * Haenszel procedure conditions on each stratum's margins, sums the observed
 * minus expected cell counts, and divides by the summed hypergeometric
 * variance. It also yields a pooled odds ratio as a ratio of two weighted
 * averages. Both quantities are computed stratum by stratum here.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(strata)
 *   Space: O(strata) for the tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each stratum is a grid row with four cells a, b, c, d.
 *   - The stratum being processed is highlighted and the final frame is green.
 *   - Meta records n, expected count, variance, accumulated sums, the pooled
 *     odds ratio, and the CMH statistic.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Table = [number, number, number, number];

interface CmhInput {
    strata?: Table[];
}

const DEFAULT_STRATA: Table[] = [
    [10, 20, 30, 40],
    [5, 15, 10, 30],
    [8, 12, 4, 16],
];
const ROLES = ["a", "b", "c", "d"];

function makeCells(strata: Table[], activeRow: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    strata.forEach((table, row) => {
        table.forEach((value, col) => {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (row === activeRow) {
                state = "highlight";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: `${ROLES[col]}=${value}`,
                value,
                state,
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, role: ROLES[col] ?? "cell" },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CmhInput | null) ?? {};
    const raw = Array.isArray(task.strata) ? task.strata.slice(0, 200) : DEFAULT_STRATA;
    const strata: Table[] = raw.map((entry) => {
        const cells = Array.isArray(entry) ? entry : [];
        return [
            Math.max(0, Number(cells[0]) || 0),
            Math.max(0, Number(cells[1]) || 0),
            Math.max(0, Number(cells[2]) || 0),
            Math.max(0, Number(cells[3]) || 0),
        ];
    });

    let aExpSum = 0;
    let varSum = 0;
    let orNum = 0;
    let orDen = 0;
    let step = 0;

    const emit = (
        line: number,
        description: string,
        activeRow: number,
        done: boolean,
        extra: Record<string, unknown> = {},
    ): VisualFrame => {
        const oddsRatio = orDen !== 0 ? orNum / orDen : 0;
        const chiSquare = varSum > 0 ? Math.max(0, Math.abs(aExpSum) - 0.5) ** 2 / varSum : 0;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(strata, activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: strata.length,
                cols: 4,
                aExpSum,
                varSum,
                orNum,
                orDen,
                oddsRatio,
                chiSquare,
                activeRow,
                done,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Cochran-Mantel-Haenszel over ${strata.length} strata.`, -1, false);

    for (let row = 0; row < strata.length; row += 1) {
        const [a, b, c, d] = strata[row]!;
        yield emit(1, `Stratum ${row + 1}: a=${a}, b=${b}, c=${c}, d=${d}.`, row, false);
        const n = a + b + c + d;
        yield emit(2, `Stratum ${row + 1} has ${n} observations.`, row, false, { n });
        const expected = n > 0 ? ((a + b) * (a + c)) / n : 0;
        yield emit(3, `Expected count of cell a is ${expected.toFixed(4)}.`, row, false, {
            expected,
        });
        const variance = n > 1 ? ((a + b) * (a + c) * (b + d) * (c + d)) / (n * n * (n - 1)) : 0;
        yield emit(4, `Hypergeometric variance of cell a is ${variance.toFixed(4)}.`, row, false, {
            variance,
        });

        aExpSum += a - expected;
        varSum += variance;
        if (n > 0) {
            orNum += (a * d) / n;
            orDen += (b * c) / n;
        }
        yield emit(
            5,
            `Accumulated a - expected = ${aExpSum.toFixed(4)} and variance ${varSum.toFixed(4)}.`,
            row,
            false,
        );
    }

    const oddsRatio = orDen !== 0 ? orNum / orDen : 0;
    const chiSquare = varSum > 0 ? Math.max(0, Math.abs(aExpSum) - 0.5) ** 2 / varSum : 0;
    yield emit(
        6,
        `CMH statistic is ${chiSquare.toFixed(4)} with the pooled odds ratio ${oddsRatio.toFixed(4)}.`,
        -1,
        false,
    );
    yield emit(7, `Done: ${strata.length} strata combined into one conditional test.`, -1, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A treatment may look harmful overall while helping in every subgroup, because the subgroups differ in size and baseline risk. Mantel and Haenszel's idea is to compare each stratum's observed count with the count expected if treatment and outcome were independent inside that stratum, then add those comparisons over strata. Each stratum contributes according to how much information it carries, so large strata count more without letting any one table dominate.",
        invariants: [
            "Each stratum's expected count depends only on its margins, not on the association inside it.",
            "The variance contribution is zero for a table with fewer than two observations.",
            "The pooled odds ratio is a weighted average of per-stratum odds ratios with weights a*d/n and b*c/n.",
            "The statistic is nonnegative because the Yates correction is clamped at zero.",
        ],
        correctness:
            "Conditional on the margins of a 2x2 table, the top-left count is hypergeometric with mean (a+b)(a+c)/n and the stated variance. Summing independent centered counts gives a statistic whose mean is zero under the null of no association, and dividing the squared sum by the summed variance yields an approximately standard normal square, hence a chi-square with one degree of freedom. The pooled odds ratio is the Mantel-Haenszel estimator, which is consistent for the common odds ratio when the per-stratum odds ratios are equal.",
        complexityRationale:
            "Every stratum is visited once and each visit does a constant amount of arithmetic, so the total time is linear in the number of strata. The tables themselves take O(strata) space and the running sums are constant.",
        uses: [
            "Meta-analysis of clinical trials with binary outcomes",
            "Case-control studies matched on confounders",
            "A/B tests segmented by device or region where segment sizes differ",
        ],
        references: [
            "Mantel and Haenszel, Statistical Aspects of the Analysis of Data from Retrospective Studies of Disease, JNCI 1959",
            "Cochran, Some Methods for Strengthening the Common Chi-Square Tests, Biometrics 1954",
        ],
        workedExample:
            "Two strata each with n = 100. In the first the cells are 10, 20, 30, 40, so the expected a is 30 and the variance is about 14.7. In the second the cells are 5, 15, 10, 30, with expected a near 8.3. The observed a values sum to 15 against an expected 38.3, and the pooled odds ratio weights the two per-stratum ratios by their a*d/n and b*c/n terms.",
    },
    id: "cochran-mantel-haenszel",
    name: "Cochran-Mantel-Haenszel Test",
    category: "statistics-probability",
    complexity: { time: "O(strata)", space: "O(strata)" },
    defaultInput: { strata: DEFAULT_STRATA },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the expected, variance, and odds-ratio sums to zero",
        "for each stratum with a 2x2 table (a, b, c, d)",
        "n = a + b + c + d",
        "expected = (a + b)(a + c) / n",
        "variance = (a + b)(a + c)(b + d)(c + d) / (n^2 (n - 1))",
        "accumulate a - expected and variance; add a*d/n and b*c/n to the odds sums",
        "CMH statistic = (|sum of a - expected| - 0.5)^2 / total variance",
        "done: report the pooled odds ratio and the CMH statistic",
    ],
};

export default module;
