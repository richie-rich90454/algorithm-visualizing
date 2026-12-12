/**
 * intraclass-correlation.ts - Intraclass Correlation Coefficient ICC(1,1)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The intraclass correlation measures how much of the total variance in a set
 * of ratings comes from real differences between subjects rather than from
 * disagreement among raters. For a one-way layout with n subjects and k
 * measurements each, a one-way analysis of variance splits the total sum of
 * squares into a between-subject part SSB and a within-subject part SSW. Their
 * mean squares MSB and MSW give ICC(1,1) = (MSB - MSW) / (MSB + (k - 1) MSW),
 * which is the proportion of variance attributable to the subjects.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * k) for n subjects and k measurements
 *   Space: O(n * k) for the rating table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One grid row per subject; the last column shows its row mean.
 *   - The active subject is highlighted and finished cells turn green.
 *   - meta records SSB, SSW, both mean squares, and the ICC.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface IccInput {
    ratings?: number[][];
}

const DEFAULT_RATINGS = [
    [8, 7, 9],
    [6, 5, 7],
    [4, 3, 5],
    [2, 1, 3],
    [7, 6, 8],
    [3, 2, 4],
];

/** Grid cells for the ratings plus a row-mean column. */
function makeCells(ratings: number[][], rowMeans: number[], activeRow: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const k = ratings[0]?.length ?? 0;
    ratings.forEach((row, r) => {
        for (let c = 0; c < k; c += 1) {
            const value = row[c] ?? 0;
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (r === activeRow) {
                state = "highlight";
            }
            entities.push({
                id: `rating-${r}-${c}`,
                type: "cell" as const,
                label: String(value),
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: "rating" },
            });
        }
        entities.push({
            id: `mean-${r}`,
            type: "cell" as const,
            label: `m=${(rowMeans[r] ?? 0).toFixed(2)}`,
            value: rowMeans[r] ?? 0,
            state: done ? "sorted" : r === activeRow ? "comparing" : "visited",
            x: k,
            y: r,
            width: 0,
            height: 0,
            metadata: { row: r, col: k, role: "row-mean" },
        });
    });
    return entities;
}

/** The ICC generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IccInput | null) ?? {};
    const raw = Array.isArray(task.ratings) && task.ratings.length > 1 ? task.ratings : DEFAULT_RATINGS;
    const k = raw.reduce((min, row) => Math.min(min, row.length), Number.POSITIVE_INFINITY);
    const ratings = raw.map((row) => row.slice(0, Number.isFinite(k) ? k : 0).map((value) => Number(value) || 0));
    const n = ratings.length;
    const columns = ratings[0]?.length ?? 0;

    const rowMeans = ratings.map((row) => row.reduce((a, b) => a + b, 0) / Math.max(1, row.length));
    const grandMean = rowMeans.reduce((a, b) => a + b, 0) / Math.max(1, n);

    let SSB = 0;
    for (const mean of rowMeans) {
        SSB += columns * (mean - grandMean) * (mean - grandMean);
    }
    let SSW = 0;
    ratings.forEach((row, r) => {
        for (const value of row) {
            const deviation = value - (rowMeans[r] ?? 0);
            SSW += deviation * deviation;
        }
    });
    const dfB = Math.max(1, n - 1);
    const dfW = Math.max(1, n * (columns - 1));
    const MSB = SSB / dfB;
    const MSW = SSW / dfW;
    const icc = MSB + (columns - 1) * MSW !== 0 ? (MSB - MSW) / (MSB + (columns - 1) * MSW) : 0;

    let step = 0;
    const emit = (
        line: number,
        description: string,
        activeRow: number,
        done: boolean,
        extra: Record<string, number | number[] | string> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(ratings, rowMeans, activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                n,
                k: columns,
                grandMean,
                rowMeans: rowMeans.slice(),
                SSB,
                SSW,
                dfB,
                dfW,
                MSB,
                MSW,
                icc,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `${n} subjects with ${columns} measurements each.`, -1, false);

    for (let r = 0; r < n; r += 1) {
        yield emit(1, `Subject ${r + 1} has row mean ${(rowMeans[r] ?? 0).toFixed(4)}; grand mean ${grandMean.toFixed(4)}.`, r, false);
    }
    yield emit(2, `Between-subject sum of squares SSB = ${SSB.toFixed(4)}.`, -1, false);
    yield emit(3, `Within-subject sum of squares SSW = ${SSW.toFixed(4)}.`, -1, false);
    yield emit(4, `Degrees of freedom: ${dfB} between and ${dfW} within.`, -1, false);
    yield emit(5, `Mean squares MSB = ${MSB.toFixed(4)} and MSW = ${MSW.toFixed(4)}.`, -1, false);
    yield emit(6, `ICC(1,1) = (${MSB.toFixed(4)} - ${MSW.toFixed(4)}) / (${MSB.toFixed(4)} + ${columns - 1} * ${MSW.toFixed(4)}) = ${icc.toFixed(6)}.`, -1, false);
    yield emit(7, `Done: ICC(1,1) = ${icc.toFixed(6)}.`, -1, true);
}

/** The ICC module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If raters mostly agree with each other and subjects really differ, most of the variation lives between subjects. If raters wander independently, most variation is within subjects. The intraclass correlation is the ratio of between-subject variance to total variance, estimated from the two mean squares of a one-way ANOVA. Unlike Pearson correlation it treats the measurements as exchangeable and has no preferred ordering.",
        invariants: [
            "SSB + SSW equals the total sum of squared deviations from the grand mean.",
            "MSB and MSW are nonnegative, so ICC is at most 1.",
            "ICC equals 1 when every subject's measurements are identical and the subject means differ.",
        ],
        correctness:
            "The one-way random-effects model writes x_ij = mu + a_i + e_ij with independent subject effects a_i and residuals e_ij. The expected mean squares are E[MSB] = sigma_e^2 + k sigma_a^2 and E[MSW] = sigma_e^2. Solving for sigma_a^2 and dividing by the total variance gives exactly (MSB - MSW) / (MSB + (k - 1) MSW), so the estimator is a method-of-moments estimate of the variance ratio.",
        complexityRationale:
            "Each rating enters the row means, the grand mean, and the two sums of squares a constant number of times, so the pass is linear in the table size and the table itself is the only storage.",
        uses: [
            "Inter-rater reliability of clinical ratings",
            "Repeatability of measurements taken by the same instrument",
            "Variance decomposition in multilevel models",
        ],
        references: [
            "Shrout and Fleiss, Intraclass Correlations: Uses in Assessing Rater Reliability, Psychological Bulletin, 1979",
            "McGraw and Wong, Forming Inferences About Some Intraclass Correlation Coefficients, Psychological Methods, 1996",
        ],
        workedExample:
            "For six subjects with row means 8, 6, 4, 2, 7, 3 and grand mean 5, SSB = 3 * 28 = 84 and SSW = 12. Then MSB = 16.8, MSW = 1, and ICC = 15.8 / 18.8 = 0.840, indicating strong agreement relative to the between-subject spread.",
    },
    id: "intraclass-correlation",
    name: "Intraclass Correlation ICC(1,1)",
    category: "statistics-probability",
    complexity: { time: "O(n * k)", space: "O(n * k)" },
    defaultInput: { ratings: DEFAULT_RATINGS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the rating matrix with n subjects and k measurements",
        "compute the mean of each subject row and the grand mean",
        "between-subject sum of squares SSB = k * sum (rowMean - grand)^2",
        "within-subject sum of squares SSW = sum (x - rowMean)^2",
        "degrees of freedom: n - 1 between and n(k - 1) within",
        "mean squares MSB = SSB / (n - 1) and MSW = SSW / (n(k - 1))",
        "ICC = (MSB - MSW) / (MSB + (k - 1) * MSW)",
        "done: report ICC and the variance components",
    ],
};

export default module;
