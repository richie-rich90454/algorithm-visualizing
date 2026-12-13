/**
 * variance-inflation-factor.ts - Variance Inflation Factor for Multicollinearity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The variance inflation factor (VIF) of a predictor measures how much the
 * variance of its fitted coefficient is inflated by its linear relationship
 * with the other predictors. Regressing predictor j on all the others gives an
 * R squared; then VIF_j = 1 / (1 - R squared). Equivalently, VIF_j is the j-th
 * diagonal entry of the inverse of the predictor correlation matrix. A VIF of
 * one means no collinearity, and values above a threshold warn that
 * coefficients will be unstable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p^4) for p predictors (p regressions of size p, plus one inverse)
 *   Space: O(p^2) for the correlation and inverse matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A p by p grid shows the correlation matrix.
 *   - The row and column of the predictor being regressed are highlighted.
 *   - After the regressions the same grid shows the inverse matrix.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Gaussian elimination with partial pivoting; returns null for a singular system. */
function solve(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    const augmented = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(augmented[row]?.[col] ?? 0) > Math.abs(augmented[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(augmented[pivot]?.[col] ?? 0) < 1e-12) {
            return null;
        }
        const tmp = augmented[col]!;
        augmented[col] = augmented[pivot]!;
        augmented[pivot] = tmp;
        const pivotValue = augmented[col]?.[col] ?? 1;
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = (augmented[row]?.[col] ?? 0) / pivotValue;
            for (let k = col; k <= n; k += 1) {
                augmented[row]![k] = (augmented[row]?.[k] ?? 0) - factor * (augmented[col]?.[k] ?? 0);
            }
        }
    }
    return Array.from({ length: n }, (_unused, row) => (augmented[row]?.[n] ?? 0) / (augmented[row]?.[row] ?? 1));
}

/** Gauss-Jordan inverse; returns null for a singular matrix. */
function invert(matrix: number[][]): number[][] | null {
    const n = matrix.length;
    const work = matrix.map((row, index) => [
        ...row,
        ...Array.from({ length: n }, (_unused, col) => (index === col ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(work[row]?.[col] ?? 0) > Math.abs(work[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(work[pivot]?.[col] ?? 0) < 1e-12) {
            return null;
        }
        const tmp = work[col]!;
        work[col] = work[pivot]!;
        work[pivot] = tmp;
        const pivotValue = work[col]?.[col] ?? 1;
        for (let k = 0; k < 2 * n; k += 1) {
            work[col]![k] = (work[col]?.[k] ?? 0) / pivotValue;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = work[row]?.[col] ?? 0;
            for (let k = 0; k < 2 * n; k += 1) {
                work[row]![k] = (work[row]?.[k] ?? 0) - factor * (work[col]?.[k] ?? 0);
            }
        }
    }
    return work.map((row) => row.slice(n));
}

/** Build the matrix cells with an optional highlighted row and column. */
function makeCells(
    matrix: number[][],
    active: number,
    label: string,
    done: boolean,
): VisualEntity[] {
    const p = matrix.length;
    const entities: VisualEntity[] = [];
    for (let row = 0; row < p; row += 1) {
        for (let col = 0; col < p; col += 1) {
            const value = matrix[row]?.[col] ?? 0;
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (row === active || col === active) {
                state = "comparing";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: value.toFixed(3),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, matrix: label },
            });
        }
    }
    return entities;
}

/** The VIF generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { correlation?: number[][]; threshold?: number } | null
    ) ?? {};
    const raw = Array.isArray(task.correlation) && task.correlation.length > 0
        ? task.correlation
        : [
              [1, 0.8, 0.3],
              [0.8, 1, 0.5],
              [0.3, 0.5, 1],
          ];
    const p = raw.length;
    const correlation: number[][] = Array.from({ length: p }, (_unused, i) =>
        Array.from({ length: p }, (_ignored, j) => Number(raw[i]?.[j]) || 0),
    );
    const threshold = typeof task.threshold === "number" ? task.threshold : 5;

    const vifs: number[] = [];
    const rSquared: number[] = [];
    const coefficients: number[][] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(correlation, -1, "correlation", false),
        edges: [],
        description: `Read the ${p} by ${p} predictor correlation matrix; flag VIF above ${threshold}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: p, cols: p, threshold, matrix: "correlation" },
    };
    step += 1;

    for (let j = 0; j < p; j += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(correlation, j, "correlation", false),
            edges: [],
            description: `Regress predictor ${j} on the other ${p - 1} predictors.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: p, cols: p, predictor: j },
        };
        step += 1;

        const others = Array.from({ length: p }, (_unused, index) => index).filter((index) => index !== j);
        const subMatrix = others.map((row) => others.map((col) => correlation[row]?.[col] ?? 0));
        const rhs = others.map((row) => correlation[row]?.[j] ?? 0);
        const beta = p > 1 ? solve(subMatrix, rhs) : [];
        coefficients[j] = beta ?? [];
        yield {
            stepNumber: step,
            entities: makeCells(correlation, j, "correlation", false),
            edges: [],
            description: p > 1
                ? `Solved the reduced system for coefficients [${(beta ?? []).map((v) => v.toFixed(3)).join(", ")}].`
                : "Only one predictor, so the reduced system is empty.",
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows: p, cols: p, predictor: j, coefficients: beta ? [...beta] : [] },
        };
        step += 1;

        let squared = 0;
        for (let k = 0; k < others.length; k += 1) {
            squared += (rhs[k] ?? 0) * ((beta ?? [])[k] ?? 0);
        }
        squared = Math.min(1, Math.max(0, squared));
        rSquared[j] = squared;
        yield {
            stepNumber: step,
            entities: makeCells(correlation, j, "correlation", false),
            edges: [],
            description: `Predictor ${j}: R squared = ${squared.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: p, cols: p, predictor: j, rSquared: squared },
        };
        step += 1;

        const vif = squared < 1 - 1e-12 ? 1 / (1 - squared) : Number.POSITIVE_INFINITY;
        vifs[j] = vif;
        yield {
            stepNumber: step,
            entities: makeCells(correlation, j, "correlation", false),
            edges: [],
            description: `Predictor ${j}: VIF = ${Number.isFinite(vif) ? vif.toFixed(4) : "infinite"}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows: p, cols: p, predictor: j, vif: Number.isFinite(vif) ? vif : -1, infinite: !Number.isFinite(vif) },
        };
        step += 1;
    }

    const inverse = invert(correlation);
    yield {
        stepNumber: step,
        entities: inverse ? makeCells(inverse, -1, "inverse", false) : makeCells(correlation, -1, "correlation", false),
        edges: [],
        description: inverse
            ? `Inverse correlation matrix; its diagonal is [${inverse.map((row, i) => (row[i] ?? 0).toFixed(4)).join(", ")}], matching the VIFs.`
            : "The correlation matrix is singular, so no inverse exists and the VIF is infinite.",
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: p, cols: p, matrix: inverse ? "inverse" : "correlation", diagonal: inverse ? inverse.map((row, i) => row[i] ?? 0) : [] },
    };
    step += 1;

    const flagged = vifs.map((vif, index) => (vif > threshold ? index : -1)).filter((index) => index >= 0);
    let worst = 0;
    for (let j = 1; j < p; j += 1) {
        if ((vifs[j] ?? 0) > (vifs[worst] ?? 0)) {
            worst = j;
        }
    }
    yield {
        stepNumber: step,
        entities: makeCells(inverse ?? correlation, -1, inverse ? "inverse" : "correlation", false),
        edges: [],
        description: `Flagged predictors above ${threshold}: ${flagged.length > 0 ? flagged.join(", ") : "none"}; worst is predictor ${worst}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { rows: p, cols: p, flagged, worst },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(inverse ?? correlation, -1, inverse ? "inverse" : "correlation", true),
        edges: [],
        description: `Done: VIFs [${vifs.map((v) => (Number.isFinite(v) ? v.toFixed(4) : "infinite")).join(", ")}]; predictor ${worst} is most collinear.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            rows: p,
            cols: p,
            vifs: vifs.map((v) => (Number.isFinite(v) ? v : -1)),
            rSquared: [...rSquared],
            worst,
            done: true,
        },
    };
}

/** The variance inflation factor module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When one predictor can be predicted from the others, the regression cannot tell their separate effects apart, so each coefficient becomes unstable. The VIF asks how much of a predictor's variation is explained by its peers. A VIF of four means the coefficient's variance is four times what it would be with independent predictors.",
        invariants: [
            "Every VIF is at least one because an R squared lies between zero and one.",
            "The VIF equals the corresponding diagonal entry of the inverse correlation matrix.",
            "A VIF of one occurs exactly when the predictor is uncorrelated with all the others.",
        ],
        correctness:
            "For predictor j regressed on the rest, the coefficient vector solves the reduced normal equations. Its fitted R squared equals the correlation vector dotted with that solution, so 1 / (1 - R squared) is exactly the variance inflation by the standard regression formula. The block inverse identity shows the same quantity is the j-th diagonal entry of the full inverse, which the second pass verifies numerically.",
        complexityRationale:
            "Each of the p regressions solves a system of size p - 1 in O(p^3), so the loop costs O(p^4); inverting the full matrix adds O(p^3). The correlation and inverse matrices each need O(p^2) space.",
        uses: [
            "Screening predictors before fitting a multiple regression",
            "Diagnosing unstable coefficients in econometric models",
            "Deciding when to combine or drop redundant features",
        ],
        references: [
            "Marquardt, Generalized Inverses, Ridge Regression, Biased Linear Estimation, and Nonlinear Estimation, Technometrics 1970",
            "Belsley, Kuh, and Welsch, Regression Diagnostics: Identifying Influential Data and Sources of Collinearity, 1980",
        ],
        workedExample:
            "For three predictors with correlations 0.8 between the first pair and 0.5 between the second pair, regressing the first predictor on the other two gives an R squared of about 0.653, so its VIF is about 2.88. The inverse correlation matrix has 2.88 on its first diagonal, confirming the two computations agree.",
    },
    id: "variance-inflation-factor",
    name: "Variance Inflation Factor",
    category: "statistics-probability",
    complexity: { time: "O(p^4)", space: "O(p^2)" },
    defaultInput: {
        correlation: [
            [1, 0.8, 0.3],
            [0.8, 1, 0.5],
            [0.3, 0.5, 1],
        ],
        threshold: 5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the correlation matrix R of the predictors",
        "for each predictor j",
        "solve the reduced system R without j times coefficients = correlations of j with the rest",
        "R squared = correlation vector of j dotted with the coefficients",
        "VIF = 1 / (1 - R squared)",
        "invert R and confirm VIF equals each diagonal entry",
        "flag predictors whose VIF exceeds the threshold",
        "done: report all VIFs and the most collinear predictor",
    ],
};

export default module;
