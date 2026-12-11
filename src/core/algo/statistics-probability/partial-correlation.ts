/**
 * partial-correlation.ts - Partial Correlation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The partial correlation between x and y controlling for a set Z measures how
 * much x and y still move together after the part explainable by Z is removed
 * from each. It is computed by regressing x on Z and y on Z, keeping the two
 * residual vectors, and correlating those residuals. When Z explains the whole
 * apparent association, the partial correlation drops toward zero even though
 * the raw correlation is large.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * p^2) for n observations and p control variables
 *   Space: O(n * p) for the centered data and residuals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the current vector: centered x, residuals, or correlations.
 *   - The last bar of a correlation frame is highlighted.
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

/** Dot product of two vectors. */
function dot(a: number[], b: number[]): number {
    let sum = 0;
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i += 1) {
        sum += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return sum;
}

/** Correlation of two vectors, safe when a vector is all zeros. */
function correlation(a: number[], b: number[]): number {
    const normA = Math.sqrt(dot(a, a));
    const normB = Math.sqrt(dot(b, b));
    if (normA < 1e-12 || normB < 1e-12) {
        return 0;
    }
    return dot(a, b) / (normA * normB);
}

/** Build labeled bars for a numeric vector. */
function makeBars(values: number[], prefix: string, active = -1): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${prefix}${index + 1}=${value.toFixed(3)}`,
        value,
        state: index === active ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** Compute raw and partial correlations from a data matrix. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: Matrix } | null) ?? {};
    const rows: Matrix = task.rows ?? [
        [2, 1, 1, 2],
        [4, 3, 2, 1],
        [5, 4, 3, 4],
        [4, 6, 4, 3],
        [7, 5, 5, 6],
        [9, 8, 6, 5],
        [8, 9, 7, 8],
        [11, 10, 8, 7],
    ];
    const n = rows.length;
    const width = rows[0]?.length ?? 0;
    const safeWidth = Math.max(2, width);
    const columns: number[][] = Array.from({ length: safeWidth }, (_, column) =>
        rows.map((row) => row[column] ?? 0),
    );
    const controls = columns.slice(2);

    const center = (values: number[]): number[] => {
        const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
        return values.map((value) => value - avg);
    };

    const x = center(columns[0] ?? []);
    const y = center(columns[1] ?? []);
    const Z = controls.map((column) => center(column));
    const p = Z.length;

    const residualize = (target: number[]): { residual: number[]; beta: number[] } => {
        if (p === 0) {
            return { residual: [...target], beta: [] };
        }
        const ZtZ: Matrix = Array.from({ length: p }, (_, a) =>
            Array.from({ length: p }, (_, b) => dot(Z[a] ?? [], Z[b] ?? [])),
        );
        const Zty = Array.from({ length: p }, (_, a) => dot(Z[a] ?? [], target));
        const beta = solveLinear(ZtZ, Zty);
        const residual = target.map((value, i) => {
            let fitted = 0;
            for (let a = 0; a < p; a += 1) {
                fitted += (beta[a] ?? 0) * ((Z[a] ?? [])[i] ?? 0);
            }
            return value - fitted;
        });
        return { residual, beta };
    };

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(x, "x"),
        edges: [],
        description: `Loaded ${n} observations with ${p} control variable(s); examining x and y.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, controls: p },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(x, "x"),
        edges: [],
        description: `Centered every variable; x now has zero mean.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, controls: p, x: [...x], y: [...y] },
    };
    step += 1;

    const xFit = residualize(x);
    yield {
        stepNumber: step,
        entities: makeBars(xFit.residual, "rx"),
        edges: [],
        description: `Regressed x on the controls and kept the residuals rx.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { betaX: [...xFit.beta], residualX: [...xFit.residual] },
    };
    step += 1;

    const yFit = residualize(y);
    yield {
        stepNumber: step,
        entities: makeBars(yFit.residual, "ry"),
        edges: [],
        description: `Regressed y on the controls and kept the residuals ry.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { betaY: [...yFit.beta], residualY: [...yFit.residual] },
    };
    step += 1;

    const raw = correlation(x, y);
    yield {
        stepNumber: step,
        entities: makeBars([raw], "r", 0),
        edges: [],
        description: `Raw correlation of x and y is ${raw.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { raw },
    };
    step += 1;

    const partial = correlation(xFit.residual, yFit.residual);
    yield {
        stepNumber: step,
        entities: makeBars([raw, partial], "r", 1),
        edges: [],
        description: `Partial correlation of the residuals is ${partial.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { raw, partial },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([raw, partial], "r", 1),
        edges: [],
        description: `Done: raw ${raw.toFixed(4)} versus partial ${partial.toFixed(4)} after removing ${p} control variable(s).`,
        codeLineNumber: 6,
        layout: "array",
        meta: { raw, partial, n, controls: p },
    };
}

/** The partial correlation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two variables can look related only because a third drives both. Partial correlation removes the third variable from each by linear regression and then correlates what is left. If the leftover pieces still move together, the relationship is not explained by the control; if they do not, the apparent association was borrowed from the control.",
        invariants: [
            "Both residual vectors are orthogonal to every control variable.",
            "The partial correlation is bounded between -1 and 1.",
            "With no control variables the partial correlation equals the raw correlation.",
        ],
        correctness:
            "Let rx and ry be the least-squares residuals of x and y on Z. By the Frisch-Waugh-Lovell theorem, the coefficient of x in the regression of y on x and Z equals the coefficient in the simple regression of ry on rx, so the partial correlation is exactly the correlation of the two residual vectors. The residual vectors live in the orthogonal complement of the column space of Z, which is why the controls can no longer explain their covariance.",
        complexityRationale:
            "Centering is linear in n * p. Forming Z-transpose Z costs O(n * p^2), solving the p-by-p system costs O(p^3), and computing each residual vector costs O(n * p). Space is dominated by the centered data matrix at O(n * p).",
        uses: [
            "Deciding whether a biomarker is associated with an outcome beyond age and sex",
            "Building correlation networks that condition on the remaining variables",
            "Checking whether an apparent relationship survives a confounder",
        ],
        references: [
            "Yule, On the Theory of Correlation, 1897",
            "Frisch, Waugh, Partial Time Regressions as Compared with Individual Trends, Econometrica, 1933",
            "Lovric (ed.), International Encyclopedia of Statistical Science, 2011",
        ],
        workedExample:
            "Suppose x and y both rise with a control z, but for each fixed z they are unrelated. Regressing x on z leaves small residuals, and the same happens for y. The residuals no longer contain the shared rise, so their correlation is near zero even though x and y are strongly correlated overall.",
    },
    id: "partial-correlation",
    name: "Partial Correlation",
    category: "statistics-probability",
    complexity: { time: "O(n * p^2)", space: "O(n * p)" },
    defaultInput: {
        rows: [
            [2, 1, 1, 2],
            [4, 3, 2, 1],
            [5, 4, 3, 4],
            [4, 6, 4, 3],
            [7, 5, 5, 6],
            [9, 8, 6, 5],
            [8, 9, 7, 8],
            [11, 10, 8, 7],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "center every variable to zero mean",
        "regress x on the control variables and keep the residuals",
        "regress y on the control variables and keep the residuals",
        "compute the raw correlation of x and y",
        "compute the correlation of the two residual vectors",
        "report the partial correlation",
        "done: compare the raw and partial correlations",
    ],
};

export default module;
