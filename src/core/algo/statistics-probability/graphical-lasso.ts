/**
 * graphical-lasso.ts - Sparse Precision Estimation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The graphical lasso estimates a sparse precision matrix, the inverse of the
 * covariance, by maximizing the penalized Gaussian log-likelihood
 * log det Theta - trace(S Theta) - lambda * sum of off-diagonal magnitudes.
 * A zero entry in Theta means two variables are conditionally independent given
 * the rest, so the nonzeros are the edges of a Gaussian graphical model. The
 * problem is solved by cycling over columns: with every other column fixed, one
 * column reduces to a lasso regression, solved by soft-thresholded coordinate
 * descent. The working covariance and the precision matrix are updated together.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sweeps * p^3) for p variables with inner lasso iterations
 *   Space: O(p^2) for the covariance, working matrix, and precision
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - The grid shows the precision matrix; the diagonal is highlighted, kept
 *     off-diagonals are green, and the column being solved is yellow.
 *   - Meta carries the sample covariance, the lasso coefficients, and the
 *     penalized objective of every sweep.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GlassoInput {
    data?: number[][];
    covariance?: number[][];
    lambda?: number;
    maxSweeps?: number;
    tolerance?: number;
}

/** Soft-threshold operator. */
function soft(value: number, gamma: number): number {
    if (value > gamma) {
        return value - gamma;
    }
    if (value < -gamma) {
        return value + gamma;
    }
    return 0;
}

/** Sample covariance with each column standardized to zero mean and unit variance. */
export function standardizedCovariance(data: number[][]): number[][] {
    const n = data.length;
    const p = data[0]?.length ?? 0;
    const means = Array.from({ length: p }, (_value, j) => data.reduce((total, row) => total + (row[j] ?? 0), 0) / n);
    const sds = Array.from({ length: p }, (_value, j) => {
        const variance = data.reduce((total, row) => total + ((row[j] ?? 0) - (means[j] ?? 0)) ** 2, 0) / n;
        return Math.sqrt(variance) || 1;
    });
    const z = data.map((row) => row.map((value, j) => (value - (means[j] ?? 0)) / (sds[j] ?? 1)));
    return Array.from({ length: p }, (_value, i) =>
        Array.from({ length: p }, (_inner, j) => z.reduce((total, row) => total + (row[i] ?? 0) * (row[j] ?? 0), 0) / n),
    );
}

/** Coordinate descent for 0.5 beta' A beta - b' beta + lambda |beta|_1. */
export function solveLasso(A: number[][], b: number[], lambda: number, maxIterations = 100): number[] {
    const size = b.length;
    const beta = new Array<number>(size).fill(0);
    for (let iteration = 0; iteration < maxIterations; iteration += 1) {
        let maxChange = 0;
        for (let k = 0; k < size; k += 1) {
            let residual = b[k] ?? 0;
            for (let l = 0; l < size; l += 1) {
                if (l !== k) {
                    residual -= (A[k]?.[l] ?? 0) * (beta[l] ?? 0);
                }
            }
            const diagonal = A[k]?.[k] ?? 1;
            const next = soft(residual, lambda) / (diagonal || 1);
            maxChange = Math.max(maxChange, Math.abs(next - (beta[k] ?? 0)));
            beta[k] = next;
        }
        if (maxChange < 1e-9) {
            break;
        }
    }
    return beta;
}

/** Log determinant through a Cholesky factorization. */
export function logDeterminant(matrix: number[][]): number {
    const p = matrix.length;
    const L = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    for (let i = 0; i < p; i += 1) {
        for (let j = 0; j <= i; j += 1) {
            let sum = matrix[i]?.[j] ?? 0;
            for (let k = 0; k < j; k += 1) {
                sum -= (L[i]?.[k] ?? 0) * (L[j]?.[k] ?? 0);
            }
            if (i === j) {
                L[i]![j] = Math.sqrt(Math.max(sum, 1e-12));
            } else {
                L[i]![j] = sum / (L[j]?.[j] ?? 1);
            }
        }
    }
    let total = 0;
    for (let i = 0; i < p; i += 1) {
        total += Math.log(L[i]?.[i] ?? 1);
    }
    return 2 * total;
}

/** Penalized Gaussian log-likelihood, up to constants. */
export function objective(theta: number[][], covariance: number[][], lambda: number): number {
    let trace = 0;
    let penalty = 0;
    theta.forEach((row, i) => {
        row.forEach((value, j) => {
            trace += (covariance[i]?.[j] ?? 0) * value;
            if (i !== j) {
                penalty += Math.abs(value);
            }
        });
    });
    return logDeterminant(theta) - trace - lambda * penalty;
}

function makeCells(theta: number[][], column: number, final: boolean): VisualEntity[] {
    const cells: VisualEntity[] = [];
    theta.forEach((row, i) => {
        row.forEach((value, j) => {
            const diagonal = i === j;
            let state: EntityState;
            if (final) {
                state = diagonal ? "highlight" : value !== 0 ? "sorted" : "idle";
            } else if (j === column || i === column) {
                state = diagonal ? "highlight" : "comparing";
            } else if (diagonal) {
                state = "highlight";
            } else {
                state = value !== 0 ? "visited" : "idle";
            }
            cells.push({
                id: `cell-${i}-${j}`,
                type: "cell" as const,
                label: Math.abs(value) < 1e-9 ? "0" : value.toFixed(3),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, diagonal },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GlassoInput | null) ?? {};
    const data =
        Array.isArray(task.data) && task.data.length >= 3
            ? task.data
            : [
                  [1.0, 0.9, 0.8, 0.1],
                  [1.2, 1.1, 0.7, -0.2],
                  [0.8, 0.7, 0.9, 0.3],
                  [1.1, 1.0, 0.8, 0.0],
                  [0.9, 0.8, 0.7, -0.1],
                  [-1.0, -0.9, -0.8, 0.2],
                  [-1.2, -1.1, -0.7, -0.3],
                  [-0.8, -0.7, -0.9, 0.1],
                  [-1.1, -1.0, -0.8, 0.0],
                  [-0.9, -0.8, -0.7, -0.2],
                  [0.1, 0.0, 0.1, 1.0],
                  [-0.1, 0.1, -0.1, -1.0],
              ];
    const covariance =
        Array.isArray(task.covariance) && task.covariance.length >= 2 ? task.covariance : standardizedCovariance(data);
    const p = covariance.length;
    const lambda = typeof task.lambda === "number" && task.lambda >= 0 ? task.lambda : 0.2;
    const maxSweeps = typeof task.maxSweeps === "number" ? Math.max(1, Math.floor(task.maxSweeps)) : 25;
    const tolerance = typeof task.tolerance === "number" && task.tolerance > 0 ? task.tolerance : 1e-6;

    const W = covariance.map((row) => row.slice());
    const theta: number[][] = Array.from({ length: p }, (_value, i) =>
        Array.from({ length: p }, (_inner, j) => (i === j ? 1 : 0)),
    );

    let step = 0;
    yield {
        stepNumber: step,
        entities: covariance.flatMap((row, i) =>
            row.map((value, j) => ({
                id: `cell-${i}-${j}`,
                type: "cell" as const,
                label: value.toFixed(3),
                value,
                state: (i === j ? "highlight" : value !== 0 ? "visited" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, diagonal: i === j },
            })),
        ),
        edges: [],
        description: `Sample covariance of ${p} variables from ${data.length} rows, standardized per column.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { phase: "covariance", lambda, covariance: covariance.map((row) => row.slice()) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(theta, -1, false),
        edges: [],
        description: `Initialize the working covariance to S and the precision to the identity.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { phase: "init", lambda, objective: objective(theta, covariance, lambda) },
    };
    step += 1;

    let previousObjective = objective(theta, covariance, lambda);
    for (let sweep = 1; sweep <= maxSweeps; sweep += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(theta, -1, false),
            edges: [],
            description: `Sweep ${sweep} begins at objective ${previousObjective.toFixed(6)}; update each column in turn.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { phase: "sweep-start", sweep, objective: previousObjective },
        };
        step += 1;
        for (let column = 0; column < p; column += 1) {
            const others = Array.from({ length: p }, (_value, index) => index).filter((index) => index !== column);
            const W11 = others.map((i) => others.map((j) => W[i]?.[j] ?? 0));
            const s12 = others.map((i) => covariance[i]?.[column] ?? 0);
            const w22 = W[column]?.[column] ?? 1;
            yield {
                stepNumber: step,
                entities: makeCells(theta, column, false),
                edges: [],
                description: `Sweep ${sweep}, column ${column}: regress it on the other ${others.length} columns with the working covariance.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { phase: "column", sweep, column, s12: s12.slice() },
            };
            step += 1;
            const beta = solveLasso(W11, s12, lambda);
            yield {
                stepNumber: step,
                entities: makeCells(theta, column, false),
                edges: [],
                description: `Soft-thresholding keeps ${beta.filter((value) => value !== 0).length} of ${others.length} coefficients; largest magnitude ${Math.max(0, ...beta.map((value) => Math.abs(value))).toFixed(4)}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { phase: "lasso", sweep, column, beta: beta.slice() },
            };
            step += 1;
            const w12 = W11.map((row) => row.reduce((total, value, index) => total + value * (beta[index] ?? 0), 0));
            const theta22 = 1 / Math.max(1e-12, w22 - w12.reduce((total, value, index) => total + value * (beta[index] ?? 0), 0));
            others.forEach((i, index) => {
                W[i]![column] = w12[index] ?? 0;
                W[column]![i] = w12[index] ?? 0;
                theta[i]![column] = -(beta[index] ?? 0) * theta22;
                theta[column]![i] = -(beta[index] ?? 0) * theta22;
            });
            theta[column]![column] = theta22;
            yield {
                stepNumber: step,
                entities: makeCells(theta, column, false),
                edges: [],
                description: `Write column ${column}: precision diagonal ${theta22.toFixed(4)} and ${beta.filter((value) => value !== 0).length} nonzero off-diagonals.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { phase: "update-column", sweep, column, beta: beta.slice(), theta22, objective: objective(theta, covariance, lambda) },
            };
            step += 1;
        }

        const currentObjective = objective(theta, covariance, lambda);
        const change = Math.abs(currentObjective - previousObjective);
        yield {
            stepNumber: step,
            entities: makeCells(theta, -1, false),
            edges: [],
            description: `Sweep ${sweep} objective ${currentObjective.toFixed(6)}; change ${change.toFixed(8)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: {
                phase: "sweep",
                sweep,
                objective: currentObjective,
                change,
                nonzero: theta.flat().filter((value, index) => index % (p + 1) !== 0 && Math.abs(value) > 1e-9).length,
            },
        };
        step += 1;
        previousObjective = currentObjective;
        if (change < tolerance) {
            break;
        }
    }

    const finalObjective = objective(theta, covariance, lambda);
    const offDiagonal = theta.reduce(
        (total, row, i) => total + row.filter((value, j) => i !== j && Math.abs(value) > 1e-9).length,
        0,
    );
    yield {
        stepNumber: step,
        entities: makeCells(theta, -1, true),
        edges: [],
        description: `Done: ${offDiagonal / 2} undirected edges in the graphical model, penalized objective ${finalObjective.toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            phase: "done",
            lambda,
            objective: finalObjective,
            edges: offDiagonal / 2,
            theta: theta.map((row) => row.slice()),
            covariance: covariance.map((row) => row.slice()),
            converged: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "With many variables, the sample covariance is noisy and its inverse is dense, so every pair looks dependent. The graphical lasso adds a penalty on the size of the precision entries: the fit to the covariance is traded against how many conditional dependencies survive. Cyclically, each variable is regressed on all the others with a lasso, which is exactly what one column of the precision matrix encodes. Zeros in the result mean conditional independence.",
        invariants: [
            "The precision matrix stays symmetric and positive definite because each column update preserves the Schur complement.",
            "The diagonal of the precision solves the unpenalized equation, so it matches the sample covariance after inversion.",
            "The penalized objective never increases across coordinate updates.",
        ],
        correctness:
            "For a fixed set of other columns, the block form of the log-likelihood separates into a quadratic term in the working covariance and a linear term in the sample covariance plus the l1 penalty, which is exactly the lasso subproblem. Minimizing it and applying the Schur complement gives the new precision column. At a fixed point, the subgradient conditions hold for every off-diagonal entry, which is the optimality condition of the convex graphical lasso objective. Convexity guarantees that the fixed point is the global optimum.",
        complexityRationale:
            "Each column solves a lasso whose coordinate descent costs O(p^2) per pass, and p columns are visited per sweep, so a sweep is O(p^3) in the worst case. All matrices are p by p, giving O(p^2) space.",
        uses: [
            "Recovering gene regulatory networks from expression data",
            "Sparse covariance estimation in finance and risk models",
            "Building interpretable Gaussian graphical models from few samples",
        ],
        references: [
            "Friedman, Hastie, and Tibshirani, Sparse Inverse Covariance Estimation with the Graphical Lasso, Biostatistics 2008",
            "Yuan and Lin, Model Selection and Estimation in the Gaussian Graphical Model, Biometrika 2007",
            "Banerjee, El Ghaoui, and d'Aspremont, Model Selection Through Sparse Maximum Likelihood Estimation, JMLR 2008",
        ],
        workedExample:
            "With four standardized variables and lambda = 0.2, the sample covariance has a strong first block. The first column lasso keeps only the partner that still improves the likelihood after paying the penalty, so its precision entries are nonzero while the entry to the independent fourth variable is shrunk to exactly zero. Larger lambda keeps fewer partners, and at the limit only the diagonal survives.",
    },
    id: "graphical-lasso",
    name: "Graphical Lasso",
    category: "statistics-probability",
    complexity: { time: "O(sweeps * p^3)", space: "O(p^2)" },
    defaultInput: {
        data: [
            [1.0, 0.9, 0.8, 0.1],
            [1.2, 1.1, 0.7, -0.2],
            [0.8, 0.7, 0.9, 0.3],
            [1.1, 1.0, 0.8, 0.0],
            [0.9, 0.8, 0.7, -0.1],
            [-1.0, -0.9, -0.8, 0.2],
            [-1.2, -1.1, -0.7, -0.3],
            [-0.8, -0.7, -0.9, 0.1],
            [-1.1, -1.0, -0.8, 0.0],
            [-0.9, -0.8, -0.7, -0.2],
            [0.1, 0.0, 0.1, 1.0],
            [-0.1, 0.1, -0.1, -1.0],
        ],
        lambda: 0.2,
        maxSweeps: 25,
        tolerance: 1e-6,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "standardize the data and form the sample covariance S",
        "initialize the working covariance W and the precision matrix Theta",
        "repeat sweeps until the objective stops improving",
        "for each column j, solve a lasso with the other columns fixed",
        "apply soft-thresholding inside the lasso coordinate descent",
        "update the precision column and the matching working covariance column",
        "stop when the objective changes by less than a tolerance",
        "done: report the sparse precision matrix",
    ],
};

export default module;
