/**
 * lsqr.ts - LSQR for Sparse Least Squares
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LSQR solves min ||A x - b|| by reducing A to a bidiagonal matrix with the
 * Golub-Kahan process and solving that small problem by QR. Each iteration
 * produces a pair of scalars alpha and beta, applies a Givens rotation, and
 * takes a step in a direction w. It is numerically stable, works with A given
 * only through matrix-vector products, and usually converges in a handful of
 * iterations for well-conditioned problems.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * m * n) for an m-by-n matrix
 *   Space: O(m + n) for the vectors plus O(iterations * n) history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per unknown shows the current solution estimate.
 *   - The newest iterate is highlighted; the converged one is green.
 *   - Residual estimates and bidiagonalization scalars ride in metadata.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface LsqrIteration {
    x: number[];
    residualEstimate: number;
    trueResidual: number;
    alpha: number;
    beta: number;
    rho: number;
}

export interface LsqrResult {
    x: number[];
    iterations: LsqrIteration[];
    residualEstimate: number;
    trueResidual: number;
    converged: boolean;
}

function norm(vector: number[]): number {
    let total = 0;
    for (const value of vector) total += value * value;
    return Math.sqrt(total);
}

function matVec(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) => {
        let total = 0;
        for (let j = 0; j < row.length; j += 1) total += (row[j] ?? 0) * (vector[j] ?? 0);
        return total;
    });
}

function matTVec(matrix: number[][], vector: number[]): number[] {
    const columns = matrix[0]?.length ?? 0;
    const result = new Array<number>(columns).fill(0);
    for (let i = 0; i < matrix.length; i += 1) {
        const row = matrix[i] ?? [];
        for (let j = 0; j < columns; j += 1)
            result[j] = (result[j] ?? 0) + (row[j] ?? 0) * (vector[i] ?? 0);
    }
    return result;
}

/** Run LSQR on a dense small matrix. */
export function lsqr(
    matrix: number[][],
    rhs: number[],
    maxIterations: number,
    tolerance: number,
): LsqrResult {
    const m = matrix.length;
    const n = matrix[0]?.length ?? 0;
    let beta = norm(rhs);
    let u = beta > 0 ? rhs.map((value) => value / beta) : new Array<number>(m).fill(0);
    let v = matTVec(matrix, u);
    let alpha = norm(v);
    if (alpha > 0) v = v.map((value) => value / alpha);
    let w = v.slice();
    const x = new Array<number>(n).fill(0);
    let phibar = beta;
    let rhobar = alpha;
    const iterations: LsqrIteration[] = [];
    let converged = false;

    for (let k = 0; k < maxIterations; k += 1) {
        const av = matVec(matrix, v);
        u = av.map((value, i) => value - alpha * (u[i] ?? 0));
        beta = norm(u);
        if (beta > 0) u = u.map((value) => value / beta);

        const atu = matTVec(matrix, u);
        v = atu.map((value, j) => value - beta * (v[j] ?? 0));
        alpha = norm(v);
        if (alpha > 0) v = v.map((value) => value / alpha);

        const rho = Math.hypot(rhobar, beta);
        if (rho === 0) break;
        const c = rhobar / rho;
        const s = beta / rho;
        const theta = s * alpha;
        rhobar = -c * alpha;
        const phi = c * phibar;
        phibar = s * phibar;

        const step = phi / rho;
        for (let j = 0; j < n; j += 1) x[j] = (x[j] ?? 0) + step * (w[j] ?? 0);
        for (let j = 0; j < n; j += 1) w[j] = (v[j] ?? 0) - (theta / rho) * (w[j] ?? 0);

        const residualVector = matVec(matrix, x).map((value, i) => value - (rhs[i] ?? 0));
        iterations.push({
            x: x.slice(),
            residualEstimate: Math.abs(phibar),
            trueResidual: norm(residualVector),
            alpha,
            beta,
            rho,
        });
        if (Math.abs(phibar) <= tolerance) {
            converged = true;
            break;
        }
    }

    const last = iterations[iterations.length - 1];
    return {
        x: x.slice(),
        iterations,
        residualEstimate: last?.residualEstimate ?? Math.abs(phibar),
        trueResidual: last?.trueResidual ?? norm(rhs),
        converged,
    };
}

function makeBars(values: number[], active: boolean, done: boolean): VisualEntity[] {
    return values.map((value, index) => {
        const state: EntityState = done
            ? "sorted"
            : active && index === values.length - 1
              ? "comparing"
              : "idle";
        return {
            id: `unknown-${index}`,
            type: "bar" as const,
            label: `x${index} = ${value.toFixed(4)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            matrix?: number[][];
            rhs?: number[];
            maxIterations?: number;
            tolerance?: number;
        } | null) ?? {};
    const matrix =
        Array.isArray(task.matrix) && task.matrix.length > 0
            ? task.matrix.map((row) =>
                  Array.isArray(row) ? row.map((value) => Number(value) || 0) : [],
              )
            : [
                  [1, 1],
                  [1, 2],
                  [1, 3],
                  [1, 4],
              ];
    const rhs =
        Array.isArray(task.rhs) && task.rhs.length === matrix.length
            ? task.rhs.map((value) => Number(value) || 0)
            : [2, 3, 5, 4];
    const maxIterations = Math.min(
        20,
        Math.max(1, Math.floor(Number(task.maxIterations ?? 6)) || 6),
    );
    const tolerance = Number(task.tolerance ?? 1e-9) || 1e-9;
    const result = lsqr(matrix, rhs, maxIterations, tolerance);
    const base = {
        rows: matrix.length,
        columns: matrix[0]?.length ?? 0,
        maxIterations,
        tolerance,
        converged: result.converged,
    };

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(new Array<number>(matrix[0]?.length ?? 0).fill(0), false, false),
        edges: [],
        description: `Begin LSQR for a ${matrix.length}-by-${matrix[0]?.length ?? 0} system; normalize b to u and A-transpose u to v.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, iteration: -1, phase: "bidiagonalize" },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(new Array<number>(matrix[0]?.length ?? 0).fill(0), false, false),
        edges: [],
        description: `Initialize x to zero, w to v, and the residual estimate to norm of b = ${Math.sqrt(rhs.reduce((a, b) => a + b * b, 0)).toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, iteration: -1, phase: "initialize" },
    };

    for (let k = 0; k < result.iterations.length; k += 1) {
        const entry = result.iterations[k]!;
        const partial = {
            ...base,
            iteration: k,
            residualEstimate: entry.residualEstimate,
            trueResidual: entry.trueResidual,
            alpha: entry.alpha,
            beta: entry.beta,
            rho: entry.rho,
            x: entry.x,
        };
        yield {
            stepNumber: step++,
            entities: makeBars(entry.x, false, false),
            edges: [],
            description: `Iteration ${k + 1}: update u with A v minus alpha u and renormalize to beta ${entry.beta.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { ...partial, phase: "u" },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(entry.x, false, false),
            edges: [],
            description: `Update v with A-transpose u minus beta v and renormalize to alpha ${entry.alpha.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { ...partial, phase: "v" },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(entry.x, false, false),
            edges: [],
            description: `Givens rotation with rho ${entry.rho.toFixed(4)} keeps the bidiagonal factor upper triangular.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...partial, phase: "rotation" },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(entry.x, false, false),
            edges: [],
            description: `Residual estimate ${entry.residualEstimate.toFixed(6)}; the step length is set from phi over rho.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { ...partial, phase: "residual" },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(entry.x, true, false),
            edges: [],
            description: `Add the step to x: [${entry.x.map((value) => value.toFixed(4)).join(", ")}] and update w.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { ...partial, phase: "update" },
        };
    }

    yield {
        stepNumber: step,
        entities: makeBars(result.x, false, true),
        edges: [],
        description: `Done: x = [${result.x.map((value) => value.toFixed(5)).join(", ")}], true residual ${result.trueResidual.toExponential(2)} after ${result.iterations.length} iteration(s).`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            ...base,
            iteration: result.iterations.length,
            x: result.x,
            residualEstimate: result.residualEstimate,
            trueResidual: result.trueResidual,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Solving least squares by forming A-transpose A squares the condition number and can lose accuracy. LSQR instead peels A into a tiny bidiagonal matrix using only matrix-vector products, solves that small triangular problem stably, and builds the solution step by step. It is like conjugate gradients, but for the rectangular system directly.",
        invariants: [
            "Each step keeps u and v unit vectors and produces nonnegative alpha and beta.",
            "The QR factor of the bidiagonal matrix stays upper triangular after each Givens rotation.",
            "The residual estimate is the absolute value of the transformed right-hand side.",
        ],
        correctness:
            "The Golub-Kahan process generates orthonormal bases for the Krylov spaces of A-transpose A, so after k steps it captures the dominant k-dimensional subspace of the normal equations. Applying Givens rotations solves the projected least-squares problem exactly, and the accumulated steps give the least-squares solution restricted to that subspace. When the process is exhausted the solution equals the normal-equation solution, which the tests verify against an independent Gaussian elimination.",
        complexityRationale:
            "Each iteration costs one matrix-vector product and one transpose product, O(m n) for a dense m-by-n matrix, and a constant amount of vector arithmetic, so I iterations cost O(I m n). Storing u, v, w, x takes O(m + n), and the iterate history takes O(I n).",
        uses: [
            "Large sparse least-squares and tomography reconstruction",
            "Solving ill-conditioned linear systems without forming normal equations",
            "Regularized regression where only matrix-vector products are available",
        ],
        references: [
            "Paige and Saunders, LSQR: An Algorithm for Sparse Linear Equations and Sparse Least Squares, 1982",
            "Golub and Van Loan, Matrix Computations, Chapter 7",
        ],
        workedExample:
            "For the 2-by-2 system A = [[1, 1], [1, -1]] and b = [3, 1], the exact solution is [2, 1]. LSQR reaches it in two iterations: the first captures most of the solution and the second removes the remaining residual.",
    },
    id: "lsqr",
    name: "LSQR Least Squares",
    category: "numerical-optimization",
    complexity: { time: "O(iterations * m * n)", space: "O(m + n + iterations * n)" },
    defaultInput: {
        matrix: [
            [1, 1],
            [1, 2],
            [1, 3],
            [1, 4],
        ],
        rhs: [2, 3, 5, 4],
        maxIterations: 6,
        tolerance: 1e-9,
    },
    visualType: "array",
    run,
    pseudocode: [
        "set u to b normalized and v to A-transpose u normalized",
        "initialize x to zero, w to v, and the residual estimate to norm of b",
        "for each iteration set u to A v minus alpha u and renormalize",
        "set v to A-transpose u minus beta v and renormalize",
        "compute the Givens rotation of the bidiagonal factor",
        "update the residual estimate and the step length",
        "add the step to x and update the direction w",
        "done: report x and the residual",
    ],
};

export default module;
