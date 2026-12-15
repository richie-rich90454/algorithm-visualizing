/**
 * nystrom-approximation.ts - Nystrom Low-Rank Kernel Approximation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A full n by n kernel matrix costs O(n^2) memory, which becomes prohibitive
 * for large datasets. The Nystrom method picks m landmark points, inverts the
 * small m by m block between them, and reconstructs every entry with
 * K ~ K_nm * K_mm^-1 * K_mn. The reconstructed matrix is used for kernel ridge
 * regression and compared against the exact solution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 + n * m^2 + m^3)
 *   Space: O(n^2) for the reconstructed matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Every frame draws a matrix of cells; the cell value is the entry.
 *   - Landmark rows and columns are highlighted while the block is assembled.
 *   - Metadata tracks the relative Frobenius error and the ridge predictions.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface NystromInput {
    xs: number[];
    targets: number[];
    landmarks: number;
    sigma: number;
    lambda: number;
}

/** Gaussian kernel between two scalars. */
function kernel(a: number, b: number, sigma: number): number {
    const diff = a - b;
    return Math.exp(-(diff * diff) / (2 * sigma * sigma));
}

/** Full symmetric kernel matrix. */
function gram(xs: number[], sigma: number): number[][] {
    return xs.map((a) => xs.map((b) => kernel(a, b, sigma)));
}

/** Invert a small dense matrix with Gauss-Jordan elimination and partial pivoting. */
function invert(matrix: number[][]): number[][] {
    const n = matrix.length;
    const a = matrix.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) {
            continue;
        }
        [a[col], a[pivot]] = [a[pivot] ?? [], a[col] ?? []];
        const diagonal = a[col]?.[col] ?? 1;
        for (let j = 0; j < 2 * n; j += 1) {
            a[col]![j] = (a[col]?.[j] ?? 0) / diagonal;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            if (factor === 0) {
                continue;
            }
            for (let j = 0; j < 2 * n; j += 1) {
                a[row]![j] = (a[row]?.[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    return a.map((row) => row.slice(n));
}

/** Solve A x = b for a small dense system. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) {
            continue;
        }
        [a[col], a[pivot]] = [a[pivot] ?? [], a[col] ?? []];
        const diagonal = a[col]?.[col] ?? 1;
        for (let j = col; j <= n; j += 1) {
            a[col]![j] = (a[col]?.[j] ?? 0) / diagonal;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            if (factor === 0) {
                continue;
            }
            for (let j = col; j <= n; j += 1) {
                a[row]![j] = (a[row]?.[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

/** Dense matrix product A * B. */
function multiply(left: number[][], right: number[][]): number[][] {
    const rows = left.length;
    const inner = right.length;
    const cols = right[0]?.length ?? 0;
    const result: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let i = 0; i < rows; i += 1) {
        for (let k = 0; k < inner; k += 1) {
            const factor = left[i]?.[k] ?? 0;
            if (factor === 0) {
                continue;
            }
            for (let j = 0; j < cols; j += 1) {
                result[i]![j] = (result[i]?.[j] ?? 0) + factor * (right[k]?.[j] ?? 0);
            }
        }
    }
    return result;
}

/** Relative Frobenius error between the exact and reconstructed kernel. */
function relativeError(exact: number[][], approximate: number[][]): number {
    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < exact.length; i += 1) {
        for (let j = 0; j < exact.length; j += 1) {
            const difference = (exact[i]?.[j] ?? 0) - (approximate[i]?.[j] ?? 0);
            numerator += difference * difference;
            denominator += (exact[i]?.[j] ?? 0) * (exact[i]?.[j] ?? 0);
        }
    }
    return Math.sqrt(numerator / Math.max(denominator, 1e-15));
}

/** Render a matrix as grid cells. */
function matrixEntities(
    matrix: number[][],
    landmarks: Set<number>,
    activeRow: number,
    activeCol: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    matrix.forEach((row, r) => {
        row.forEach((value, c) => {
            let state: EntityState = "idle";
            if (r === activeRow && c === activeCol) {
                state = "pivot";
            } else if (landmarks.has(r) || landmarks.has(c)) {
                state = "comparing";
            } else if (Math.abs(value) > 1e-9) {
                state = "visited";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: value.toFixed(3),
                value,
                state,
                x: c,
                y: r,
                width: 1,
                height: 1,
                metadata: { row: r, col: c, landmark: landmarks.has(r) || landmarks.has(c) },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<NystromInput> | null) ?? {};
    const xs = Array.isArray(task.xs) && task.xs.length >= 4 ? task.xs : [0, 0.4, 0.8, 1.2, 1.6, 2.0, 2.4, 2.8];
    const targets =
        Array.isArray(task.targets) && task.targets.length === xs.length
            ? task.targets
            : [0.1, 0.6, 1.1, 1.4, 1.9, 2.4, 2.7, 3.2];
    const sigma = typeof task.sigma === "number" && task.sigma > 0 ? task.sigma : 1;
    const lambda = typeof task.lambda === "number" && task.lambda >= 0 ? task.lambda : 0.1;
    const n = xs.length;
    const requested = typeof task.landmarks === "number" ? Math.floor(task.landmarks) : 4;
    const m = Math.max(2, Math.min(n, requested));

    const landmarkIndices: number[] = [];
    for (let i = 0; i < m; i += 1) {
        landmarkIndices.push(Math.round((i * (n - 1)) / (m - 1)));
    }
    const landmarkSet = new Set(landmarkIndices);

    let step = 0;
    const frame = (
        description: string,
        codeLineNumber: number,
        matrix: number[][],
        landmarks: Set<number>,
        activeRow: number,
        activeCol: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: matrixEntities(matrix, landmarks, activeRow, activeCol),
        edges: [],
        description,
        codeLineNumber,
        layout: "matrix",
        meta: { rows: matrix.length, cols: matrix[0]?.length ?? 0, n, m, sigma, lambda, ...meta },
    });

    const full = gram(xs, sigma);
    yield frame(`Full ${n} by ${n} Gaussian kernel matrix.`, 0, full, new Set(), -1, -1, {});
    step += 1;

    yield frame(
        `Selected ${m} landmark points: ${landmarkIndices.join(", ")}.`,
        1,
        full,
        landmarkSet,
        -1,
        -1,
        { landmarks: landmarkIndices.join(",") },
    );
    step += 1;

    const kmm = landmarkIndices.map((r) => landmarkIndices.map((c) => kernel(xs[r] ?? 0, xs[c] ?? 0, sigma)));
    yield frame(`Assembled the ${m} by ${m} landmark block K_mm.`, 2, kmm, new Set(landmarkIndices.map((_, i) => i)), -1, -1, {});
    step += 1;

    const inverse = invert(kmm);
    yield frame("Inverted K_mm with Gauss-Jordan elimination.", 3, inverse, new Set(), -1, -1, {});
    step += 1;

    const knm = xs.map((_, r) => landmarkIndices.map((c) => kernel(xs[r] ?? 0, xs[c] ?? 0, sigma)));
    yield frame(`Formed K_nm with shape ${n} by ${m}.`, 4, knm, new Set(landmarkIndices.map((_, i) => i)), -1, -1, {});
    step += 1;

    const knot = multiply(knm, inverse);
    const kmn = landmarkIndices.map((c) => xs.map((x) => kernel(x, xs[c] ?? 0, sigma)));
    const approximate = multiply(knot, kmn);
    const error = relativeError(full, approximate);
    yield frame("Reconstructed K as K_nm times the inverse of K_mm times K_mn.", 5, approximate, new Set(), -1, -1, { relativeError: error });
    step += 1;

    yield frame(`Relative Frobenius error ${error.toFixed(5)} against the exact kernel.`, 6, approximate, new Set(), -1, -1, { relativeError: error });
    step += 1;

    const exactSystem = full.map((row, i) => row.map((value, j) => value + (i === j ? lambda : 0)));
    const approximateSystem = approximate.map((row, i) => row.map((value, j) => value + (i === j ? lambda : 0)));
    const exactAlpha = solve(exactSystem, targets);
    const approximateAlpha = solve(approximateSystem, targets);
    let predictionGap = 0;
    for (let i = 0; i < n; i += 1) {
        predictionGap = Math.max(predictionGap, Math.abs((exactAlpha[i] ?? 0) - (approximateAlpha[i] ?? 0)));
    }
    yield frame(
        `Kernel ridge solved both systems; largest coefficient gap ${predictionGap.toFixed(5)}.`,
        7,
        approximate,
        new Set(),
        -1,
        -1,
        { relativeError: error, predictionGap },
    );
    step += 1;

    yield frame(
        `Done: ${m} landmarks gave ${(error * 100).toFixed(2)}% relative error and coefficient gap ${predictionGap.toFixed(5)}.`,
        8,
        full,
        landmarkSet,
        -1,
        -1,
        { relativeError: error, predictionGap, exactAlpha: exactAlpha.map((v) => Number(v.toFixed(6))).join(",") },
    );
}

const module: AlgorithmModule = {
    id: "nystrom-approximation",
    name: "Nystrom Kernel Approximation",
    category: "ml-ai",
    complexity: { time: "O(n^2 + n*m^2 + m^3)", space: "O(n^2)" },
    defaultInput: {
        xs: [0, 0.4, 0.8, 1.2, 1.6, 2.0, 2.4, 2.8],
        targets: [0.1, 0.6, 1.1, 1.4, 1.9, 2.4, 2.7, 3.2],
        landmarks: 4,
        sigma: 1,
        lambda: 0.1,
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "given n points, a kernel width sigma, and m landmark indices",
        "choose m landmark points spread across the sample",
        "form the m by m kernel block K_mm between landmarks",
        "invert K_mm with pivoted Gauss-Jordan elimination",
        "form the n by m cross block K_nm",
        "reconstruct K as K_nm times inverse of K_mm times K_mn",
        "measure the relative Frobenius error against the exact kernel",
        "solve kernel ridge regression with the exact and reconstructed kernels",
        "report the error and the largest coefficient gap",
    ],
    education: {
        intuition:
            "The kernel matrix carries far more entries than the data has degrees of freedom. If a small set of landmarks spans the same function space, every row can be written as a combination of landmark similarities, so the whole matrix is rebuilt from a much smaller block.",
        invariants: [
            "The reconstructed matrix is symmetric positive semidefinite when K_mm is invertible.",
            "Landmark rows and columns of the reconstruction equal the exact kernel entries.",
            "Increasing the number of landmarks never increases the rank of the approximation beyond m.",
        ],
        correctness:
            "The Nystrom reconstruction is the best rank-m approximation of the kernel in the range of K_nm when K_mm is the exact landmark block. For any landmark set, K_nm K_mm^-1 K_mn interpolates the exact rows on the landmarks and matches the exact matrix on the sampled subspace, which bounds the residual by the mass outside that subspace.",
        complexityRationale:
            "Forming the full kernel costs O(n^2). Inverting the landmark block costs O(m^3), the product K_nm K_mm^-1 costs O(n * m^2), and the final product costs O(n^2 * m), dominated by the n^2 reconstruction. Memory is O(n^2) for the dense matrices.",
        uses: [
            "Scaling kernel ridge regression and Gaussian processes to large samples",
            "Speeding up spectral clustering on similarity graphs",
            "Approximating attention matrices in long-sequence models",
        ],
        references: [
            "Williams and Seeger, Using the Nystrom Method to Speed Up Kernel Machines, NeurIPS 2001",
            "Drineas and Mahoney, On the Nystrom Method for Approximating a Gram Matrix, COLT 2005",
        ],
        workedExample:
            "With eight points on a line, four evenly spaced landmarks reconstruct the smooth Gaussian kernel almost exactly, and the ridge coefficients differ from the exact solve by a small amount. Moving to two landmarks leaves visible error in the rows between them.",
    },
};

export default module;
