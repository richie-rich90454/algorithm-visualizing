/**
 * robust-pca.ts - Robust PCA by Principal Component Pursuit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ordinary PCA assumes the data is low rank plus small dense noise. Robust PCA
 * instead splits an observed matrix M into a low-rank part L and a sparse part
 * S whose entries can be arbitrarily large, so gross corruptions do not drag
 * the principal directions around. The convex program minimizes the nuclear
 * norm of L plus lambda times the one-norm of S subject to M = L + S, solved
 * here with the augmented Lagrange multiplier method.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * m * n * min(m, n)) for the SVD of each residual
 *   Space: O(m * n) for the two matrix factors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sparse component is drawn on the left grid and the low-rank
 *     component on the right grid.
 *   - Nonzero entries are highlighted; the final frame marks everything as
 *     sorted.
 *   - meta carries the iteration, reconstruction error, rank, and support.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

function zeros(rows: number, cols: number): Matrix {
    return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
}

function transpose(matrix: Matrix): Matrix {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    const result = zeros(cols, rows);
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            result[col]![row] = matrix[row]?.[col] ?? 0;
        }
    }
    return result;
}

function multiply(a: Matrix, b: Matrix): Matrix {
    const rows = a.length;
    const inner = b.length;
    const cols = b[0]?.length ?? 0;
    const result = zeros(rows, cols);
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            let sum = 0;
            for (let k = 0; k < inner; k += 1) {
                sum += (a[row]?.[k] ?? 0) * (b[k]?.[col] ?? 0);
            }
            result[row]![col] = sum;
        }
    }
    return result;
}

function frobenius(matrix: Matrix): number {
    let sum = 0;
    for (const row of matrix) {
        for (const value of row) {
            sum += value * value;
        }
    }
    return Math.sqrt(sum);
}



/** Cyclic Jacobi eigen-decomposition of a symmetric matrix. */
function jacobiEigen(matrix: Matrix): { values: number[]; vectors: Matrix } {
    const n = matrix.length;
    const a = matrix.map((row) => row.slice());
    const v = zeros(n, n);
    for (let i = 0; i < n; i += 1) {
        v[i]![i] = 1;
    }
    for (let sweep = 0; sweep < 100; sweep += 1) {
        let off = 0;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                off += (a[p]?.[q] ?? 0) ** 2;
            }
        }
        if (off < 1e-20) {
            break;
        }
        for (let p = 0; p < n - 1; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = a[p]?.[q] ?? 0;
                if (Math.abs(apq) < 1e-15) {
                    continue;
                }
                const theta = ((a[q]?.[q] ?? 0) - (a[p]?.[p] ?? 0)) / (2 * apq);
                const sign = theta >= 0 ? 1 : -1;
                const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;
                const app = a[p]?.[p] ?? 0;
                const aqq = a[q]?.[q] ?? 0;
                a[p]![p] = app - t * apq;
                a[q]![q] = aqq + t * apq;
                a[p]![q] = 0;
                a[q]![p] = 0;
                for (let k = 0; k < n; k += 1) {
                    if (k === p || k === q) {
                        continue;
                    }
                    const akp = a[k]?.[p] ?? 0;
                    const akq = a[k]?.[q] ?? 0;
                    a[k]![p] = c * akp - s * akq;
                    a[p]![k] = a[k]![p] ?? 0;
                    a[k]![q] = s * akp + c * akq;
                    a[q]![k] = a[k]![q] ?? 0;
                }
                for (let k = 0; k < n; k += 1) {
                    const vkp = v[k]?.[p] ?? 0;
                    const vkq = v[k]?.[q] ?? 0;
                    v[k]![p] = c * vkp - s * vkq;
                    v[k]![q] = s * vkp + c * vkq;
                }
            }
        }
    }
    return { values: a.map((row, index) => row[index] ?? 0), vectors: v };
}

/** Nuclear-norm proximal step: singular values shrunk by tau. */
function singularValueThreshold(matrix: Matrix, tau: number): Matrix {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    const gram = multiply(transpose(matrix), matrix);
    const { values, vectors } = jacobiEigen(gram);
    const result = zeros(rows, cols);
    for (let i = 0; i < cols; i += 1) {
        const sigma = Math.sqrt(Math.max(0, values[i] ?? 0));
        const shrunk = Math.max(sigma - tau, 0);
        if (sigma < 1e-12 || shrunk <= 0) {
            continue;
        }
        const u = new Array<number>(rows).fill(0);
        for (let row = 0; row < rows; row += 1) {
            let sum = 0;
            for (let col = 0; col < cols; col += 1) {
                sum += (matrix[row]?.[col] ?? 0) * (vectors[col]?.[i] ?? 0);
            }
            u[row] = sum / sigma;
        }
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                result[row]![col] += shrunk * (u[row] ?? 0) * (vectors[col]?.[i] ?? 0);
            }
        }
    }
    return result;
}

function softThreshold(matrix: Matrix, tau: number): Matrix {
    return matrix.map((row) =>
        row.map((value) => Math.sign(value) * Math.max(Math.abs(value) - tau, 0)),
    );
}

function rankOf(matrix: Matrix, relative = 1e-3): number {
    const gram = multiply(transpose(matrix), matrix);
    const { values } = jacobiEigen(gram);
    const singular = values.map((value) => Math.sqrt(Math.max(0, value)));
    const largest = Math.max(...singular, 0);
    return singular.filter((value) => value > relative * largest).length;
}

function supportOf(matrix: Matrix, tolerance = 1e-6): number {
    let count = 0;
    for (const row of matrix) {
        for (const value of row) {
            if (Math.abs(value) > tolerance) {
                count += 1;
            }
        }
    }
    return count;
}

function makeCells(lowRank: Matrix, sparse: Matrix, done: boolean): VisualEntity[] {
    const rows = lowRank.length;
    const cols = lowRank[0]?.length ?? 0;
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const sparseValue = sparse[row]?.[col] ?? 0;
            let sparseState: EntityState = Math.abs(sparseValue) > 0.05 ? "highlight" : "idle";
            if (done) {
                sparseState = "sorted";
            }
            entities.push({
                id: `sparse-${row}-${col}`,
                type: "cell",
                label: sparseValue.toFixed(2),
                value: sparseValue,
                state: sparseState,
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, role: "sparse" },
            });
            const lowValue = lowRank[row]?.[col] ?? 0;
            let lowState: EntityState = Math.abs(lowValue) > 0.05 ? "visited" : "idle";
            if (done) {
                lowState = "sorted";
            }
            entities.push({
                id: `low-${row}-${col}`,
                type: "cell",
                label: lowValue.toFixed(2),
                value: lowValue,
                state: lowState,
                x: cols + 1 + col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, role: "low-rank" },
            });
        }
    }
    return entities;
}

function buildData(): Matrix {
    const matrix = Array.from({ length: 6 }, (_row, row) =>
        Array.from({ length: 6 }, (_col, col) => 2 * row + 3 * col + 2),
    );
    matrix[1]![4] = (matrix[1]?.[4] ?? 0) + 14;
    matrix[4]![0] = (matrix[4]?.[0] ?? 0) - 12;
    matrix[5]![3] = (matrix[5]?.[3] ?? 0) + 11;
    return matrix;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: Matrix; maxIterations?: number; tolerance?: number; lambda?: number } | null) ?? {};
    const data =
        Array.isArray(task.matrix) && task.matrix.length > 0 && Array.isArray(task.matrix[0])
            ? task.matrix.map((row) => row.map(Number))
            : buildData();
    const maxIterations = Math.max(1, Math.min(60, Math.floor(task.maxIterations ?? 40)));
    const tolerance = typeof task.tolerance === "number" && task.tolerance > 0 ? task.tolerance : 1e-7;
    const rows = data.length;
    const cols = data[0]?.length ?? 0;
    const lambda =
        typeof task.lambda === "number" && task.lambda > 0
            ? task.lambda
            : 1 / Math.sqrt(Math.max(rows, cols));

    let lowRank = zeros(rows, cols);
    let sparse = zeros(rows, cols);
    const spectral = Math.sqrt(
        Math.max(...jacobiEigen(multiply(transpose(data), data)).values.map((value) => Math.max(0, value))),
    );
    let maxEntry = 0;
    for (const row of data) {
        for (const value of row) {
            maxEntry = Math.max(maxEntry, Math.abs(value));
        }
    }
    const dualScale = Math.max(spectral, maxEntry / lambda, 1e-12);
    let dual = data.map((row) => row.map((value) => value / dualScale));
    let mu = 1.25 / Math.max(spectral, 1e-12);
    const rho = 1.5;
    let error = 1;
    let iteration = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(lowRank, sparse, false),
        edges: [],
        description: `Robust PCA on a ${rows} by ${cols} matrix with lambda ${lambda.toFixed(4)}; start from zero factors.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { iteration, error, mu, lambda, rank: 0, support: 0, lowRank, sparse },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(lowRank, sparse, false),
        edges: [],
        description: `Repeat until the relative reconstruction error falls below ${tolerance}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { iteration, error, mu, lambda, rank: 0, support: 0, lowRank, sparse },
    };
    step += 1;

    for (let index = 0; index < maxIterations; index += 1) {
        iteration = index + 1;
        const residualLow = zeros(rows, cols);
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                residualLow[row]![col] =
                    (data[row]?.[col] ?? 0) - (sparse[row]?.[col] ?? 0) + (dual[row]?.[col] ?? 0) / mu;
            }
        }
        lowRank = singularValueThreshold(residualLow, 1 / mu);
        const rank = rankOf(lowRank);
        if (index < 10) {
            yield {
                stepNumber: step,
                entities: makeCells(lowRank, sparse, false),
                edges: [],
                description: `Iteration ${iteration}: shrink the singular values of the residual; rank ${rank}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { iteration, error, mu, lambda, rank, support: supportOf(sparse), lowRank, sparse },
            };
            step += 1;
        }

        const residualSparse = zeros(rows, cols);
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                residualSparse[row]![col] =
                    (data[row]?.[col] ?? 0) - (lowRank[row]?.[col] ?? 0) + (dual[row]?.[col] ?? 0) / mu;
            }
        }
        sparse = softThreshold(residualSparse, lambda / mu);
        if (index < 10) {
            yield {
                stepNumber: step,
                entities: makeCells(lowRank, sparse, false),
                edges: [],
                description: `Iteration ${iteration}: shrink the entries of the residual; support ${supportOf(sparse)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { iteration, error, mu, lambda, rank, support: supportOf(sparse), lowRank, sparse },
            };
            step += 1;
        }

        const difference = zeros(rows, cols);
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const value =
                    (data[row]?.[col] ?? 0) - (lowRank[row]?.[col] ?? 0) - (sparse[row]?.[col] ?? 0);
                difference[row]![col] = value;
                dual[row]![col] = (dual[row]?.[col] ?? 0) + mu * value;
            }
        }
        error = frobenius(difference) / Math.max(1e-12, frobenius(data));
        mu = Math.min(1e6, mu * rho);
        if (index < 10) {
            yield {
                stepNumber: step,
                entities: makeCells(lowRank, sparse, false),
                edges: [],
                description: `Iteration ${iteration}: dual update, relative error ${error.toExponential(2)}, penalty ${mu.toFixed(3)}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { iteration, error, mu, lambda, rank, support: supportOf(sparse), lowRank, sparse },
            };
            step += 1;
        }
        if (error < tolerance) {
            break;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(lowRank, sparse, true),
        edges: [],
        description: `Done after ${iteration} iterations: low-rank rank ${rankOf(lowRank)}, sparse support ${supportOf(sparse)}, relative error ${error.toExponential(2)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            iteration,
            error,
            mu,
            lambda,
            rank: rankOf(lowRank),
            support: supportOf(sparse),
            lowRank,
            sparse,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a few cells of a table are badly wrong, least-squares PCA tilts every direction to accommodate them. Robust PCA says instead that the table is mostly a clean low-rank pattern plus a few large sparse mistakes. Minimizing the nuclear norm keeps the first part simple, minimizing the one-norm keeps the second part empty except where the data forces an entry, and the constraint makes the two parts add back up to the data.",
        invariants: [
            "The low-rank and sparse parts always sum to approximately the observed matrix.",
            "The nuclear norm of the low-rank part never increases across proximal steps.",
            "The one-norm of the sparse part never increases across proximal steps.",
        ],
        correctness:
            "The augmented Lagrangian is the constrained objective plus a quadratic penalty for M - L - S. Alternating the two proximal steps minimizes over L and S exactly, and the dual update drives the constraint residual to zero. For incoherent low-rank matrices and sufficiently sparse corruption, the convex optimum recovers the true pair (L, S) with high probability, which is the principal component pursuit guarantee.",
        complexityRationale:
            "Every iteration computes one SVD of an m by n residual, costing O(m n min(m, n)) with the Jacobi method on the smaller Gram matrix, so the total is that times the iteration count. Two m by n matrices are stored, giving O(m n) space.",
        uses: [
            "Background subtraction in video surveillance",
            "Recovering structure from corrupted sensor matrices",
            "Robust subspace modeling before clustering or classification",
        ],
        references: [
            "Candès et al., Robust Principal Component Analysis?, Journal of the ACM, 2011",
            "Lin, Chen, and Ma, The Augmented Lagrange Multiplier Method for Exact Recovery of Corrupted Low-Rank Matrices, 2010",
        ],
        workedExample:
            "Take a rank-two 6 by 6 matrix whose entries follow 2i + 3j + 2 and corrupt three cells by +14, -12, and +11. The nuclear-norm step keeps the smooth two-direction structure in L, while the one-norm step isolates the three large deviations in S. After a handful of dual updates the residual is nearly zero and only those three entries of S remain large.",
    },
    id: "robust-pca",
    name: "Robust PCA",
    category: "ml-ai",
    complexity: { time: "O(iterations * m * n * min(m, n))", space: "O(m * n)" },
    defaultInput: { matrix: buildData(), maxIterations: 60, tolerance: 1e-9 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the low-rank part, sparse part, and dual variable",
        "repeat while the relative reconstruction error exceeds the tolerance",
        "shrink the singular values of the residual to update the low-rank part",
        "shrink the entries of the residual to update the sparse part",
        "update the dual variable and increase the penalty",
        "done: report the rank and the sparse support",
    ],
};

export default module;
