/**
 * copod-outlier-detection.ts - COPOD: Copula-Based Outlier Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * COPOD turns every feature into an empirical copula by replacing each value
 * with its mid-rank empirical CDF. A point is suspicious when at least one of
 * its marginal tail probabilities is tiny. The method scores each point three
 * ways - all left tails, all right tails, and a skew-guided choice of tail -
 * and keeps the largest. No tuning and no assumption about the shape of the
 * data are required.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 * d) to build each empirical CDF by direct counting
 *   Space: O(n * d) for the data, the CDF values, and the tail probabilities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The data is a grid: one row per point, one column per feature.
 *   - The active feature is comparing, the active point is active, and cells
 *     whose chosen tail probability falls below 0.1 are flagged as errors.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CopodInput {
    data?: number[][];
}

const FLOOR = 1e-12;

function moments(column: number[]): { mean: number; std: number; skew: number } {
    const n = column.length;
    if (n === 0) {
        return { mean: 0, std: 0, skew: 0 };
    }
    const mean = column.reduce((sum, value) => sum + value, 0) / n;
    const m2 = column.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n;
    const m3 = column.reduce((sum, value) => sum + (value - mean) ** 3, 0) / n;
    const std = Math.sqrt(m2);
    return { mean, std, skew: m2 === 0 ? 0 : m3 / m2 ** 1.5 };
}

/** Mid-rank empirical CDF: (# values at or below x - 0.5) / n. */
function ecdf(column: number[], value: number): number {
    const count = column.filter((entry) => entry <= value).length;
    return (count - 0.5) / column.length;
}

function makeCells(
    data: number[][],
    currentDim: number | null,
    currentPoint: number | null,
    tails: number[][],
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < data.length; row += 1) {
        for (let col = 0; col < (data[row]?.length ?? 0); col += 1) {
            const value = data[row]?.[col] ?? 0;
            const tail = tails[row]?.[col] ?? 0.5;
            let state: EntityState = "idle";
            if (tail < 0.1) {
                state = "error";
            } else if (row === currentPoint) {
                state = "active";
            } else if (col === currentDim) {
                state = "comparing";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: value.toFixed(2),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, value, tail },
            });
        }
    }
    return cells;
}

function matrixOf(values: number[][]): number[][] {
    return values.map((row) => row.map((value) => Number(value.toFixed(6))));
}

/** The COPOD generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CopodInput | null) ?? {};
    const data: number[][] = task.data ?? [
        [1.0, 1.1, 0.9],
        [1.2, 0.8, 1.0],
        [0.8, 1.0, 1.1],
        [1.1, 1.2, 0.8],
        [0.9, 0.9, 1.2],
        [8.0, 0.5, 7.5],
    ];
    const rows = data.length;
    const cols = rows > 0 ? data[0]!.length : 0;
    const columns: number[][] = Array.from({ length: cols }, (_unused, col) =>
        data.map((row) => row[col] ?? 0),
    );
    const stats = columns.map((column) => moments(column));
    const cdf: number[][] = data.map((row) => row.map((value, col) => ecdf(columns[col] ?? [], value)));
    const tails: number[][] = cdf.map((row, r) =>
        row.map((value, col) => {
            const skew = stats[col]?.skew ?? 0;
            const left = value;
            const right = 1 - value;
            return Math.min(1 - FLOOR, Math.max(FLOOR, skew > 0 ? right : left));
        }),
    );
    const left = cdf.map((row) => -row.reduce((sum, value) => sum + Math.log(Math.max(FLOOR, value)), 0));
    const right = cdf.map((row) =>
        -row.reduce((sum, value) => sum + Math.log(Math.max(FLOOR, 1 - value)), 0),
    );
    const skewScore = tails.map((row) =>
        -row.reduce((sum, value) => sum + Math.log(Math.max(FLOOR, value)), 0),
    );
    const scores = left.map((value, index) => Math.max(value, right[index]!, skewScore[index]!));
    const ranked = scores
        .map((score, index) => ({ score, index }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map((entry) => entry.index);

    let step = 0;
    const baseMeta = () => ({ rows, cols, skewness: stats.map((entry) => Number(entry.skew.toFixed(6))) });

    yield {
        stepNumber: step,
        entities: makeCells(data, null, null, cdf.map((row) => row.map((value) => Math.min(value, 1 - value)))),
        edges: [],
        description: `Read a ${rows} by ${cols} data matrix; mid-rank tails stay strictly inside (0, 1).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...baseMeta(), ecdf: matrixOf(cdf) },
    };
    step += 1;

    for (let col = 0; col < cols; col += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(data, col, null, tails),
            edges: [],
            description: `Feature ${col} has skewness ${stats[col]!.skew.toFixed(3)}; ${stats[col]!.skew > 0 ? "the right tail is long" : "the left tail is long or the feature is symmetric"}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { ...baseMeta(), dimension: col },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(data, col, null, cdf.map((row) => row.map((value) => Math.min(value, 1 - value)))),
            edges: [],
            description: `Compute the mid-rank empirical CDF of feature ${col}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...baseMeta(), dimension: col, ecdf: matrixOf(cdf) },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(data, col, null, tails),
            edges: [],
            description: `Feature ${col} uses the ${stats[col]!.skew > 0 ? "right" : "left"} tail for its skew-guided score.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { ...baseMeta(), dimension: col, tail: matrixOf(tails) },
        };
        step += 1;
    }

    for (let row = 0; row < rows; row += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(data, null, row, tails),
            edges: [],
            description: `Point ${row}: left ${left[row]!.toFixed(3)}, right ${right[row]!.toFixed(3)}, skew-guided ${skewScore[row]!.toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { ...baseMeta(), point: row, left: left[row], right: right[row], skewScore: skewScore[row] },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(data, null, row, tails),
            edges: [],
            description: `Point ${row} takes the maximum, ${scores[row]!.toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { ...baseMeta(), point: row, score: scores[row], scores: scores.map((value) => Number(value.toFixed(6))) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(data, null, null, tails),
        edges: [],
        description: `Done: points ordered by outlier score [${ranked.join(", ")}].`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            ...baseMeta(),
            scores: scores.map((value) => Number(value.toFixed(6))),
            ranked,
        },
    };
}

/** The COPOD module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A value that sits deep in the tail of its feature is unusual, and an unusual value in any single feature is enough to make a point suspect. COPOD converts each feature into a uniform scale with its empirical CDF, so tail probabilities become comparable across features, then adds up the surprise in each direction. Taking the largest of the left, right, and skew-guided totals avoids punishing a point merely because a feature is lopsided.",
        invariants: [
            "Every mid-rank CDF value lies strictly between 0 and 1, so every logarithm is finite.",
            "The final score is the maximum of the left, right, and skew-guided aggregates.",
            "A point's score never decreases when one of its marginal tails becomes smaller.",
        ],
        correctness:
            "The empirical CDF is a valid distribution function for each feature, so the transformed values are valid copula observations. For a point, the negative log of a marginal tail is a nonnegative surprise, and the sum over features is the negative log of the product of the marginals, which is the empirical copula's joint tail under independence. The maximum over the three aggregations is therefore an upper bound on the independent-tail surprise and is never smaller than any single direction.",
        complexityRationale:
            "Building each of the d empirical CDFs by counting values at or below every entry costs O(n^2) per feature, for O(n^2 * d) total. The data, CDF, and tail matrices each hold n * d numbers, giving O(n * d) space.",
        uses: [
            "Unsupervised anomaly detection in tabular data",
            "A parameter-free baseline in outlier detection benchmarks",
            "Flagging suspicious rows before a human review",
        ],
        references: [
            "Li, Zhao, Botta, Ionescu, and Hu, COPOD: Copula-Based Outlier Detection, IEEE ICDM 2020",
            "Liu, Ting, and Zhou, Isolation Forest, IEEE ICDM 2008",
        ],
        workedExample:
            "Six three-dimensional points cluster near 1 in every feature except one at (8.0, 0.5, 7.5). Its first and third features have right-tail probabilities near 0.08, while the others sit near 0.5. The outlier therefore has the largest total surprise and is ranked first.",
    },
    id: "copod-outlier-detection",
    name: "COPOD Outlier Detection",
    category: "ml-ai",
    complexity: { time: "O(n^2 * d)", space: "O(n * d)" },
    defaultInput: {
        data: [
            [1.0, 1.1, 0.9],
            [1.2, 0.8, 1.0],
            [0.8, 1.0, 1.1],
            [1.1, 1.2, 0.8],
            [0.9, 0.9, 1.2],
            [8.0, 0.5, 7.5],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the data matrix and set a small tail floor",
        "for each dimension, compute its skewness",
        "for each value, compute the mid-rank empirical CDF",
        "choose the left or right tail from the skew sign",
        "aggregate left, right, and skew tail scores for each point",
        "take the maximum of the three as the outlier score",
        "done: report points ordered by score",
    ],
};

export default module;
