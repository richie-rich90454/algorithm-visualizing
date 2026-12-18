/**
 * matrix-exponential.ts – Matrix Exponential by Scaling and Squaring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The exponential of a square matrix is exp(A) = I + A + A²/2! + A³/3! + ... .
 * The series converges slowly when A has a large norm, so the algorithm first
 * scales A down by a power of two, sums the Taylor series of the small matrix,
 * and then squares the result once per scale step. Squaring is valid because
 * exp(2B) = exp(B)².
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³ * (K + s)) for an n×n matrix, K series terms and s squarings
 *   Space: O(n²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current approximation is shown as cells.
 *   - The entry that changed most in this step is YELLOW (comparing).
 *   - The final matrix is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

/** Multiply two square matrices. */
function multiply(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    const out: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let k = 0; k < n; k += 1) {
            const aik = a[i]?.[k] ?? 0;
            if (aik === 0) continue;
            for (let j = 0; j < n; j += 1) {
                const row = out[i];
                if (row) row[j] = (row[j] ?? 0) + aik * (b[k]?.[j] ?? 0);
            }
        }
    }
    return out;
}

/** Add two square matrices. */
function add(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]?.[j] ?? 0)));
}

/** Divide every entry by a scalar. */
function scale(a: Matrix, factor: number): Matrix {
    return a.map((row) => row.map((value) => value / factor));
}

/** The n×n identity matrix. */
function identity(n: number): Matrix {
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
}

/** Largest absolute entry. */
function maxAbs(a: Matrix): number {
    let best = 0;
    for (const row of a) for (const value of row) best = Math.max(best, Math.abs(value));
    return best;
}

/** Largest absolute row sum (the infinity norm). */
function infinityNorm(a: Matrix): number {
    let best = 0;
    for (const row of a)
        best = Math.max(
            best,
            row.reduce((sum, value) => sum + Math.abs(value), 0),
        );
    return best;
}

/**
 * Build a matrix of cell entities.
 *
 * @param matrix The matrix to draw.
 * @param highlight Optional `row,col` to emphasize.
 * @param state State applied to the highlighted cell.
 * @returns Cell entities for the matrix layout.
 */
function makeCells(
    matrix: Matrix,
    highlight = "",
    state: EntityState = "comparing",
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const values = matrix[row] ?? [];
        for (let col = 0; col < values.length; col += 1) {
            const value = values[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value.toFixed(4),
                value,
                state: highlight === `${row},${col}` ? state : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The matrix exponential generator.
 *
 * @param input `{ matrix }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][] } | null) ?? {};
    const raw =
        Array.isArray(task.matrix) && task.matrix.length > 0
            ? task.matrix
            : [
                  [0, -2],
                  [2, 0],
              ];
    const size = Math.min(4, Math.max(1, raw.length));
    const A: Matrix = Array.from({ length: size }, (_, i) =>
        Array.from({ length: size }, (_, j) => {
            const value = raw[i]?.[j];
            return typeof value === "number" && Number.isFinite(value)
                ? Math.max(-1e6, Math.min(1e6, value))
                : 0;
        }),
    );

    let step = 0;
    const frame = (
        matrix: Matrix,
        description: string,
        codeLineNumber: number,
        highlight = "",
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(matrix, highlight),
        edges: [],
        description,
        codeLineNumber,
        layout: "matrix",
        meta,
    });

    yield frame(A, `Read the ${size}x${size} matrix A.`, 0, "", { size });
    step += 1;

    const norm = infinityNorm(A);
    const squarings = norm > 1 ? Math.max(0, Math.ceil(Math.log2(norm))) : 0;
    yield frame(
        A,
        `The infinity norm is ${norm.toFixed(3)}, so scale by 2^${squarings}.`,
        1,
        "0,0",
        { norm, squarings },
    );
    step += 1;

    const divisor = 2 ** squarings;
    const B = scale(A, divisor);
    yield frame(B, `B = A / ${divisor}.`, 2, "0,0", { divisor });
    step += 1;

    let sum = identity(size);
    let term = identity(size);
    yield frame(sum, "Start with sum = I and term = I.", 3, "0,0", { k: 0 });
    step += 1;

    const limit = 30;
    let used = 0;
    for (let k = 1; k <= limit; k += 1) {
        term = scale(multiply(term, B), k);
        sum = add(sum, term);
        used = k;
        const magnitude = maxAbs(term);
        yield frame(
            sum,
            `Term ${k}: term = term·B/${k}; largest entry is ${magnitude.toExponential(2)}.`,
            4,
            "0,0",
            { k, termMagnitude: magnitude },
        );
        step += 1;
        if (magnitude < 1e-15) {
            break;
        }
    }

    if (squarings === 0) {
        yield frame(
            sum,
            "No squaring is needed because the norm was already at most one.",
            5,
            "0,0",
            { squarings },
        );
        step += 1;
    } else {
        for (let s = 0; s < squarings; s += 1) {
            sum = multiply(sum, sum);
            yield frame(sum, `Square the approximation (${s + 1}/${squarings}).`, 5, "0,0", {
                squared: s + 1,
            });
            step += 1;
        }
    }

    yield frame(sum, "Done: the matrix approximates exp(A).", 6, "", { terms: used, squarings });
}

/** The matrix exponential module, registered with the engine. */
const module: AlgorithmModule = {
    id: "matrix-exponential",
    name: "Matrix Exponential",
    category: "math",
    complexity: { time: "O(n³(K+s))", space: "O(n²)" },
    defaultInput: {
        matrix: [
            [0, -2],
            [2, 0],
        ],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "read the square matrix A",
        "choose a scale s so that ||A / 2^s|| is at most 1",
        "set B = A / 2^s",
        "start with sum = identity and term = identity",
        "for k = 1, 2, ...: term = term·B/k; sum = sum + term",
        "square the result s times",
        "done: sum approximates exp(A)",
    ],
    education: {
        intuition:
            "The exponential of a number is a power series; the exponential of a matrix is the same series with matrix products. A large matrix makes the early terms huge before the factorial in the denominator catches up, which causes cancellation. Scaling the matrix down keeps the series tame, and squaring restores the original scale using exp(A) = exp(A/2)^2.",
        invariants: [
            "After s squarings the result represents exp(A) provided the scaled series represented exp(A/2^s).",
            "Every term is B^k / k! times the identity at the start of iteration k.",
            "The approximation commutes with A, since it is a polynomial in A.",
        ],
        correctness:
            "The Taylor series of exp converges for every matrix. Scaling by 2^s divides the norm, which accelerates convergence and reduces round-off, and repeated squaring uses the identity exp(X)² = exp(2X). The truncated remainder is bounded by the size of the last term, which the loop monitors.",
        complexityRationale:
            "Each series term costs one n×n matrix multiplication, O(n³), and each squaring costs the same, so the total is O(n³(K+s)). Matrices are stored as n² entries.",
        uses: [
            "Solving linear ODEs and control systems",
            "Continuous-time Markov chains and transition matrices",
            "Rotations in graphics and robotics",
        ],
        references: [
            "Moler and Van Loan, Nineteen Dubious Ways to Compute the Exponential of a Matrix, SIAM Review, 1978",
            "Higham, The Scaling and Squaring Method for the Matrix Exponential Revisited, SIAM Journal on Matrix Analysis, 2005",
        ],
        workedExample:
            "For the rotation generator A = [[0,-2],[2,0]] the norm is 2, so s = 1 and B = [[0,-1],[1,0]]. The series gives [[cos 1, -sin 1],[sin 1, cos 1]], and one squaring produces [[cos 2, -sin 2],[sin 2, cos 2]].",
    },
};

export default module;
