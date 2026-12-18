/**
 * polar-decomposition.ts - Polar Decomposition by Newton Iteration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every real square matrix factors as A = U H where U is orthogonal and H is
 * symmetric positive semi-definite (when A is nonsingular). The Newton iteration
 * X next = (X + X inverse transpose) / 2 converges quadratically to U, after
 * which H = U transpose A. It is the matrix analogue of taking the polar form
 * of a complex number and appears in continuum mechanics, computer graphics,
 * and orthogonal Procrustes alignment.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^3) for an n by n matrix
 *   Space: O(n^2) for the iterate and its inverse
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The upper block is the current iterate X, the lower block is H = X^T A.
 *   - Every frame reports the Frobenius change between successive iterates.
 *   - The final frame is green and reports both factors and the residual.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

function transpose(A: Matrix): Matrix {
    return A.map((row, i) => row.map((_, j) => A[j]?.[i] ?? 0));
}

function multiply(A: Matrix, B: Matrix): Matrix {
    const n = A.length;
    const m = B[0]?.length ?? 0;
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: m }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < B.length; k += 1) sum += (A[i]?.[k] ?? 0) * (B[k]?.[j] ?? 0);
            return sum;
        }),
    );
}

/** Gauss-Jordan inverse with partial pivoting; null when singular. */
function inverse(A: Matrix): Matrix | null {
    const n = A.length;
    const augmented: Matrix = A.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(augmented[row]?.[col] ?? 0) > Math.abs(augmented[pivot]?.[col] ?? 0))
                pivot = row;
        }
        const pivotValue = augmented[pivot]?.[col] ?? 0;
        if (Math.abs(pivotValue) < 1e-12) return null;
        const temp = augmented[col] as number[];
        augmented[col] = augmented[pivot] as number[];
        augmented[pivot] = temp;
        const rowPivot = augmented[col] as number[];
        for (let j = 0; j < 2 * n; j += 1) rowPivot[j] = (rowPivot[j] ?? 0) / pivotValue;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = augmented[row]?.[col] ?? 0;
            const target = augmented[row] as number[];
            for (let j = 0; j < 2 * n; j += 1)
                target[j] = (target[j] ?? 0) - factor * (rowPivot[j] ?? 0);
        }
    }
    return augmented.map((row) => row.slice(n));
}

function frobenius(A: Matrix): number {
    return Math.sqrt(
        A.reduce((sum, row) => sum + row.reduce((rowSum, value) => rowSum + value * value, 0), 0),
    );
}

function difference(A: Matrix, B: Matrix): Matrix {
    return A.map((row, i) => row.map((value, j) => value - (B[i]?.[j] ?? 0)));
}

function determinant(A: Matrix): number {
    if (A.length === 1) return A[0]?.[0] ?? 0;
    if (A.length === 2)
        return (A[0]?.[0] ?? 0) * (A[1]?.[1] ?? 0) - (A[0]?.[1] ?? 0) * (A[1]?.[0] ?? 0);
    let total = 0;
    for (let col = 0; col < A.length; col += 1) {
        const minor = A.slice(1).map((row) => row.filter((_, j) => j !== col));
        total += (col % 2 === 0 ? 1 : -1) * (A[0]?.[col] ?? 0) * determinant(minor);
    }
    return total;
}

function flatten(A: Matrix): number[] {
    return A.flat();
}

function makeCells(U: Matrix, H: Matrix, final: boolean): VisualEntity[] {
    const n = U.length;
    const entities: VisualEntity[] = [];
    for (let row = 0; row < 2 * n; row += 1) {
        for (let col = 0; col < n; col += 1) {
            const upper = row < n;
            const value = upper ? (U[row]?.[col] ?? 0) : (H[row - n]?.[col] ?? 0);
            const state: EntityState = final ? "sorted" : upper ? "comparing" : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: value.toFixed(4),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, matrix: upper ? "U" : "H", innerRow: upper ? row : row - n },
            });
        }
    }
    return entities;
}

/** Read and validate a 2 by 2 or 3 by 3 matrix. */
function readMatrix(input: unknown): Matrix {
    const raw = (input as { matrix?: unknown } | null)?.matrix;
    if (Array.isArray(raw) && (raw.length === 2 || raw.length === 3)) {
        const n = raw.length;
        const rows = raw.map((row) =>
            Array.isArray(row) && row.length === n
                ? row.map((value) =>
                      typeof value === "number" && Number.isFinite(value) ? value : 0,
                  )
                : null,
        );
        if (rows.every((row) => row !== null)) return rows as Matrix;
    }
    return [
        [4, 2],
        [1, 3],
    ];
}

/** The polar decomposition generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const A = readMatrix(input);
    const n = A.length;
    const maxIterations = 12;
    const tolerance = 1e-10;
    let X: Matrix = A.map((row) => [...row]);
    let change = Number.POSITIVE_INFINITY;
    let converged = false;
    let iteration = 0;
    let step = 0;

    const metaFor = (
        phase: string,
        extra: Record<string, number | boolean | string | number[]> = {},
    ) => {
        const H = multiply(transpose(X), A);
        return {
            phase,
            n,
            iteration,
            change,
            converged,
            u: flatten(X),
            h: flatten(H),
            determinant: determinant(A),
            residual: frobenius(difference(multiply(X, H), A)),
            ...extra,
        };
    };

    yield {
        stepNumber: step,
        entities: makeCells(X, multiply(transpose(X), A), false),
        edges: [],
        description: `Polar decomposition of a ${n} by ${n} matrix; the iterate starts as A.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: metaFor("init"),
    };
    step += 1;

    while (iteration < maxIterations) {
        iteration += 1;
        yield {
            stepNumber: step,
            entities: makeCells(X, multiply(transpose(X), A), false),
            edges: [],
            description: `Iteration ${iteration}: begin with the current iterate.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: metaFor("start"),
        };
        step += 1;

        const inv = inverse(X);
        if (!inv) {
            converged = false;
            yield {
                stepNumber: step,
                entities: makeCells(X, multiply(transpose(X), A), false),
                edges: [],
                description:
                    "The iterate is singular, so the inverse transpose does not exist; stopping without a factor.",
                codeLineNumber: 4,
                layout: "grid",
                meta: metaFor("singular"),
            };
            break;
        }
        const invT = transpose(inv);
        yield {
            stepNumber: step,
            entities: makeCells(X, multiply(transpose(X), A), false),
            edges: [],
            description: `Invert the iterate and transpose the result.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: metaFor("inverse", { inverse: flatten(invT) }),
        };
        step += 1;

        const next = X.map((row, i) => row.map((value, j) => 0.5 * (value + (invT[i]?.[j] ?? 0))));
        yield {
            stepNumber: step,
            entities: makeCells(next, multiply(transpose(next), A), false),
            edges: [],
            description: "Average the iterate with its inverse transpose to get the next iterate.",
            codeLineNumber: 2,
            layout: "grid",
            meta: metaFor("update", { next: flatten(next) }),
        };
        step += 1;

        change = frobenius(difference(next, X));
        X = next;
        yield {
            stepNumber: step,
            entities: makeCells(X, multiply(transpose(X), A), false),
            edges: [],
            description: `Frobenius change between successive iterates is ${change.toExponential(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: metaFor("change"),
        };
        step += 1;

        converged = change < tolerance;
        yield {
            stepNumber: step,
            entities: makeCells(X, multiply(transpose(X), A), false),
            edges: [],
            description: converged
                ? `Change ${change.toExponential(3)} is below the tolerance; stop iterating.`
                : `Change ${change.toExponential(3)} is above the tolerance; continue.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: metaFor("check"),
        };
        step += 1;
        if (converged) break;
    }

    const H = multiply(transpose(X), A);
    yield {
        stepNumber: step,
        entities: makeCells(X, H, true),
        edges: [],
        description: `Symmetric factor H = U transpose A; the orthogonal factor U is the final iterate.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: metaFor("factors"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(X, H, true),
        edges: [],
        description: `Done after ${iteration} iteration(s): residual ${frobenius(difference(multiply(X, H), A)).toExponential(3)}, converged ${converged}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: metaFor("done"),
    };
}

/** The polar decomposition module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Stretch, then rotate. Any linear map can be seen as a symmetric stretch followed by an orthogonal turn, and the polar decomposition separates the two. Newton's iteration repeatedly replaces a matrix by the average of itself and its inverse transpose, which pushes it toward the nearest orthogonal matrix while the leftover symmetric part converges to the stretch.",
        invariants: [
            "The symmetric factor is always recomputed as H = X transpose A.",
            "For a nonsingular A the iterate stays nonsingular and the iteration is well defined.",
            "At convergence U transpose U is the identity and H equals U transpose A.",
        ],
        correctness:
            "If X = U H with U orthogonal and H symmetric, then X inverse transpose = U H inverse. The Newton update gives (U H + U H inverse) / 2 = U (H + H inverse) / 2, which preserves the orthogonal factor U and maps H to (H + H inverse) / 2. For a symmetric positive definite H this map has fixed point the identity, so U is unchanged and H converges to the identity, meaning X converges to U. Once X is orthogonal, H = X transpose A is symmetric because X transpose A equals (A transpose X) transpose and A = X H. Positive semi-definiteness follows because H squared equals A transpose A.",
        complexityRationale:
            "Each iteration computes one matrix inverse and two products, each O(n^3) for an n by n matrix, plus O(n^2) element work. The iteration count is bounded by a constant here, so total time is O(iterations * n^3). The current matrix, its inverse, and the symmetric factor each need n^2 storage.",
        uses: [
            "Extracting rotation and strain in continuum mechanics",
            "Nearest-rotation alignment in graphics and robotics",
            "Orthogonal Procrustes problems in statistics",
        ],
        references: [
            "Higham, Computing the Polar Decomposition with Applications, 1986",
            "Golub and Van Loan, Matrix Computations, Section 8.6",
        ],
        workedExample:
            "For A = [[4, 2], [1, 3]] the first iterate averages A with its inverse transpose, giving a matrix closer to orthogonal. After a few quadratic steps the iterate satisfies U transpose U = I, and H = U transpose A is symmetric with H squared equal to A transpose A. The product U H reconstructs A to machine precision.",
    },
    id: "polar-decomposition",
    name: "Polar Decomposition",
    category: "numerical-optimization",
    complexity: { time: "O(iterations * n^3)", space: "O(n^2)" },
    defaultInput: {
        matrix: [
            [4, 2],
            [1, 3],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the square matrix A and set X to A",
        "repeat for a bounded number of iterations",
        "invert X and transpose the result; replace X by the average of X and its inverse transpose",
        "measure the Frobenius change between successive iterates",
        "stop when the change falls below the tolerance",
        "compute the symmetric factor H as X transpose times A",
        "done: report the orthogonal factor U = X and H",
    ],
};

export default module;
