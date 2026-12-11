/**
 * cooks-distance.ts - Cook's Distance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cook's distance measures how much a single observation moves the least
 * squares fit when it is removed. It combines the size of the observation's
 * residual, how much leverage it has over the fit, and the overall residual
 * variance into one number. Large values flag observations whose deletion
 * would change many fitted values, which is exactly what an analyst wants to
 * inspect before trusting a regression.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * p^3) for n observations and p parameters
 *   Space: O(n * p) for the design matrix and intermediate vectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Bars show coefficients, residuals, leverages, or distances.
 *   - Flagged observations are RED in the distance frames.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

/** Solve a small dense linear system with Gauss-Jordan elimination. */
function solveLinear(A: Matrix, b: number[]): number[] {
    const size = b.length;
    const augmented = A.map((row, index) => [...row, b[index] ?? 0]);
    for (let column = 0; column < size; column += 1) {
        let pivot = column;
        for (let row = column + 1; row < size; row += 1) {
            if (Math.abs(augmented[row]?.[column] ?? 0) > Math.abs(augmented[pivot]?.[column] ?? 0)) {
                pivot = row;
            }
        }
        const swap = augmented[column];
        augmented[column] = augmented[pivot] ?? [];
        augmented[pivot] = swap ?? [];
        const pivotRow = augmented[column] ?? [];
        const pivotValue = pivotRow[column] ?? 0;
        if (Math.abs(pivotValue) < 1e-12) {
            continue;
        }
        for (let row = 0; row < size; row += 1) {
            if (row === column) {
                continue;
            }
            const factor = (augmented[row]?.[column] ?? 0) / pivotValue;
            const target = augmented[row] ?? [];
            for (let col = column; col <= size; col += 1) {
                target[col] = (target[col] ?? 0) - factor * (pivotRow[col] ?? 0);
            }
        }
    }
    return Array.from({ length: size }, (_, index) => {
        const diagonal = augmented[index]?.[index] ?? 0;
        return Math.abs(diagonal) > 1e-12 ? (augmented[index]?.[size] ?? 0) / diagonal : 0;
    });
}

/** Build labeled bars, flagging indices in `flagged`. */
function makeBars(
    values: number[],
    prefix: string,
    flagged: Set<number> = new Set(),
    active = -1,
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${prefix}${index + 1}=${value.toFixed(3)}`,
        value,
        state: flagged.has(index)
            ? ("error" as const)
            : index === active
              ? ("highlight" as const)
              : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** Compute Cook's distance for every observation. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { X?: Matrix; y?: number[] } | null) ?? {};
    const X: Matrix = task.X ?? [
        [1, 1],
        [1, 2],
        [1, 3],
        [1, 4],
        [1, 5],
        [1, 6],
        [1, 10],
    ];
    const y: number[] = task.y ?? [2, 4, 6, 8, 10, 12, 9];
    const n = Math.min(X.length, y.length);
    const p = Math.max(1, X[0]?.length ?? 0);

    const design = X.slice(0, n).map((row) =>
        Array.from({ length: p }, (_, column) => row[column] ?? 0),
    );
    const response = y.slice(0, n);

    const XtX: Matrix = Array.from({ length: p }, (_, a) =>
        Array.from({ length: p }, (_, b) =>
            design.reduce((sum, row) => sum + (row[a] ?? 0) * (row[b] ?? 0), 0),
        ),
    );
    const Xty = Array.from({ length: p }, (_, a) =>
        design.reduce((sum, row, i) => sum + (row[a] ?? 0) * (response[i] ?? 0), 0),
    );
    const beta = solveLinear(XtX, Xty);
    const fitted = design.map((row) =>
        row.reduce((sum, value, column) => sum + value * (beta[column] ?? 0), 0),
    );
    const residuals = response.map((value, i) => value - (fitted[i] ?? 0));
    const sse = residuals.reduce((sum, value) => sum + value * value, 0);
    const df = Math.max(1, n - p);
    const mse = sse / df;
    const leverage = new Array<number>(n).fill(0);
    const distances = new Array<number>(n).fill(0);
    const threshold = n > 0 ? 4 / n : 0;
    const flagged = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(beta, "b"),
        edges: [],
        description: `Fitted least squares coefficients from ${n} observations and ${p} parameters.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { beta: [...beta], n, p },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(residuals, "e"),
        edges: [],
        description: `Residuals e = y - X beta have sum of squares ${sse.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { residuals: [...residuals], sse },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(residuals, "e"),
        edges: [],
        description: `Mean squared error ${mse.toFixed(4)} with ${df} degrees of freedom.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { mse, df, sse },
    };
    step += 1;

    for (let i = 0; i < n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(leverage, "h", flagged, i),
            edges: [],
            description: `Observation ${i + 1} of ${n}: inspecting its influence.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { index: i },
        };
        step += 1;

        const row = design[i] ?? [];
        const z = solveLinear(XtX, row);
        let h = 0;
        for (let column = 0; column < p; column += 1) {
            h += (row[column] ?? 0) * (z[column] ?? 0);
        }
        h = Math.min(1 - 1e-12, Math.max(0, h));
        leverage[i] = h;
        yield {
            stepNumber: step,
            entities: makeBars(leverage, "h", flagged, i),
            edges: [],
            description: `Leverage h${i + 1} = ${h.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { index: i, leverage: [...leverage] },
        };
        step += 1;

        const residual = residuals[i] ?? 0;
        const distance = (residual * residual * h) / (p * mse * (1 - h) * (1 - h));
        distances[i] = Number.isFinite(distance) ? distance : 0;
        yield {
            stepNumber: step,
            entities: makeBars(distances, "D", flagged, i),
            edges: [],
            description: `Cook's D${i + 1} = ${distances[i]?.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { index: i, cook: [...distances] },
        };
        step += 1;

        if ((distances[i] ?? 0) > threshold) {
            flagged.add(i);
        }
        yield {
            stepNumber: step,
            entities: makeBars(distances, "D", flagged, i),
            edges: [],
            description: (distances[i] ?? 0) > threshold
                ? `Observation ${i + 1} exceeds the 4/n threshold ${threshold.toFixed(4)} and is influential.`
                : `Observation ${i + 1} is below the 4/n threshold ${threshold.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { index: i, threshold, influential: [...flagged] },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(distances, "D", flagged),
        edges: [],
        description: `Done: ${flagged.size} influential observation(s) among ${n}; threshold 4/n = ${threshold.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            cook: [...distances],
            leverage: [...leverage],
            beta: [...beta],
            mse,
            threshold,
            influential: [...flagged],
        },
    };
}

/** The Cook's distance module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "One bad point can tilt a regression line. Cook's distance asks how far the fitted values would move if that point were deleted, scaled by the model's own noise level. A point with a large residual and large leverage can move the fit a lot, so the distance combines both: the residual says the point is surprising, the leverage says the fit listens to it.",
        invariants: [
            "The leverage of each observation lies between 0 and 1.",
            "The average leverage equals p / n.",
            "Cook's distance is nonnegative and grows with both the squared residual and the leverage.",
        ],
        correctness:
            "For a linear model, deleting observation i changes the fitted vector by (e_i / (1 - h_i)) * H_i, where H_i is the i-th column of the hat matrix. Taking the squared norm of that change and dividing by p times the mean squared error yields D_i = e_i^2 h_i / (p * MSE * (1 - h_i)^2). This is exactly the scaled Euclidean distance between the full and leave-one-out fits, so the formula correctly ranks observations by their influence.",
        complexityRationale:
            "Forming X-transpose X costs O(n * p^2), and solving for the coefficients costs O(p^3). Each of the n leverage computations solves a p-by-p system, giving O(n * p^3) total time. Storage is dominated by the n-by-p design matrix.",
        uses: [
            "Screening a regression for outlier observations",
            "Diagnosing a single point that drives a scientific conclusion",
            "Deciding which rows to inspect or robustify before reporting a fit",
        ],
        references: [
            "Cook, Influential Observations in Linear Regression, JASA, 1979",
            "Cook, Weisberg, Residuals and Influence in Regression, 1982",
            "Belsley, Kuh, Welsch, Regression Diagnostics, 1980",
        ],
        workedExample:
            "In a simple regression with one predictor, a point at x = 10 when the rest cluster near 1 to 6 has high leverage because it sits far from the mean of x. If its y is also far from the fitted line, the residual is large, and the product gives a Cook's distance far above 4/n. Dropping it visibly rotates the line, which is exactly what the statistic warns about.",
    },
    id: "cooks-distance",
    name: "Cook's Distance",
    category: "statistics-probability",
    complexity: { time: "O(n * p^3)", space: "O(n * p)" },
    defaultInput: {
        X: [
            [1, 1],
            [1, 2],
            [1, 3],
            [1, 4],
            [1, 5],
            [1, 6],
            [1, 10],
        ],
        y: [2, 4, 6, 8, 10, 12, 9],
    },
    visualType: "array",
    run,
    pseudocode: [
        "fit the least squares coefficients beta",
        "compute residuals e = y - X beta",
        "compute the mean squared error from the residuals",
        "for each observation i",
        "compute leverage h_i = x_i (X-transpose X)^-1 x_i-transpose",
        "compute Cook's D_i = e_i^2 h_i / (p MSE (1 - h_i)^2)",
        "flag observation i when D_i exceeds 4 / n",
        "done: report coefficients and influential points",
    ],
};

export default module;
