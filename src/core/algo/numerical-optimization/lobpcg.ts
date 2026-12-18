/**
 * lobpcg.ts - Locally Optimal Block Preconditioned Conjugate Gradient
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LOBPCG finds an extreme eigenpair of a symmetric matrix with only
 * matrix-vector products. Each iteration builds a tiny subspace from the
 * current vector, its (optionally preconditioned) residual, and the previous
 * direction, orthonormalizes it, projects the matrix onto it, and solves the
 * much smaller eigenproblem there. The smallest Ritz pair becomes the next
 * iterate, which is why the step is locally optimal for the current subspace.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (n^2 + n * m^2 + m^3)) for an n by n matrix and
 *          subspace size m (at most three)
 *   Space: O(n^2) for the matrix and O(n * m) for the basis
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per component of the current eigenvector approximation.
 *   - Two extra bars show the Rayleigh quotient and the residual norm.
 *   - meta carries the matrix, the vector, and the convergence flag.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface LobpcgInput {
    matrix?: number[][];
    start?: number[];
    iterations?: number;
    tolerance?: number;
    precondition?: boolean;
}

function dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
}

function norm(a: number[]): number {
    return Math.sqrt(dot(a, a));
}

function matVec(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) => dot(row, vector));
}

/** Cyclic Jacobi eigen-decomposition of a small symmetric matrix. */
function jacobiEigen(matrix: number[][]): { values: number[]; vectors: number[][] } {
    const n = matrix.length;
    const a = matrix.map((row) => [...row]);
    const v: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    for (let sweep = 0; sweep < 60; sweep += 1) {
        let off = 0;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                off += (a[p]?.[q] ?? 0) ** 2;
            }
        }
        if (off < 1e-24) break;
        for (let p = 0; p < n - 1; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = a[p]?.[q] ?? 0;
                if (Math.abs(apq) < 1e-18) continue;
                const app = a[p]?.[p] ?? 0;
                const aqq = a[q]?.[q] ?? 0;
                const tau = (aqq - app) / (2 * apq);
                const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
                const c = 1 / Math.sqrt(1 + t * t);
                const s = t * c;
                for (let k = 0; k < n; k += 1) {
                    const akp = a[k]?.[p] ?? 0;
                    const akq = a[k]?.[q] ?? 0;
                    if (a[k]) {
                        a[k]![p] = c * akp - s * akq;
                        a[k]![q] = s * akp + c * akq;
                    }
                }
                for (let k = 0; k < n; k += 1) {
                    const apk = a[p]?.[k] ?? 0;
                    const aqk = a[q]?.[k] ?? 0;
                    if (a[p]) a[p]![k] = c * apk - s * aqk;
                    if (a[q]) a[q]![k] = s * apk + c * aqk;
                }
                for (let k = 0; k < n; k += 1) {
                    const vkp = v[k]?.[p] ?? 0;
                    const vkq = v[k]?.[q] ?? 0;
                    if (v[k]) {
                        v[k]![p] = c * vkp - s * vkq;
                        v[k]![q] = s * vkp + c * vkq;
                    }
                }
            }
        }
    }
    return { values: a.map((row, i) => row[i] ?? 0), vectors: v };
}

function orthonormalize(vectors: number[][]): number[][] {
    const basis: number[][] = [];
    for (const vector of vectors) {
        let candidate = [...vector];
        for (let pass = 0; pass < 2; pass += 1) {
            for (const column of basis) {
                const projection = dot(candidate, column);
                candidate = candidate.map(
                    (value, index) => value - projection * (column[index] ?? 0),
                );
            }
        }
        const length = norm(candidate);
        if (length > 1e-10) {
            basis.push(candidate.map((value) => value / length));
        }
    }
    return basis;
}

function makeBars(
    vector: number[],
    rho: number,
    residual: number,
    converged: boolean,
): VisualEntity[] {
    const bars: VisualEntity[] = vector.map((value, index) => ({
        id: `x-${index}`,
        type: "bar",
        label: `x${index}=${value.toFixed(4)}`,
        value,
        state: converged ? "sorted" : "comparing",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
    bars.push({
        id: "rho",
        type: "bar",
        label: `rho=${rho.toFixed(6)}`,
        value: rho,
        state: "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {},
    });
    bars.push({
        id: "residual",
        type: "bar",
        label: `|r|=${residual.toExponential(2)}`,
        value: residual,
        state: residual < 1e-8 ? "sorted" : "active",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {},
    });
    return bars;
}

/** The LOBPCG generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LobpcgInput | null) ?? {};
    const matrix: number[][] = Array.isArray(task.matrix)
        ? task.matrix.map((row) => row.map(Number))
        : [
              [2, 1, 0],
              [1, 2, 1],
              [0, 1, 2],
          ];
    const n = matrix.length;
    const start =
        Array.isArray(task.start) && task.start.length === n
            ? task.start.map(Number)
            : new Array<number>(n).fill(1);
    const iterations = Math.min(200, Math.max(1, Math.floor(task.iterations ?? 30)));
    const tolerance =
        typeof task.tolerance === "number" && task.tolerance > 0 ? task.tolerance : 1e-8;
    const usePreconditioner = task.precondition !== false;

    let x = [...start];
    let length = norm(x);
    x =
        length > 1e-12
            ? x.map((value) => value / length)
            : new Array<number>(n).fill(0).map((_, i) => (i === 0 ? 1 : 0));
    let p: number[] | null = null;
    let rho = 0;
    let residual = Number.POSITIVE_INFINITY;
    let converged = false;
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        subspace: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(x, rho, residual, converged),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "array",
            meta: {
                dim: n,
                iteration: step,
                x: [...x],
                rho,
                residual,
                subspace,
                converged,
                matrix: matrix.flat(),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    // Seed the Rayleigh quotient and residual so the opening frame is finite.
    {
        const ax = matVec(matrix, x);
        rho = dot(x, ax);
        residual = norm(ax.map((value, index) => value - rho * (x[index] ?? 0)));
    }
    yield emit(`Minimize the Rayleigh quotient of a ${n} by ${n} symmetric matrix.`, 0, 0);

    for (let k = 0; k < iterations && !converged; k += 1) {
        const ax = matVec(matrix, x);
        rho = dot(x, ax);
        let w = ax.map((value, index) => value - rho * (x[index] ?? 0));
        residual = norm(w);
        yield emit(
            `Iteration ${k}: Rayleigh quotient ${rho.toFixed(6)}, residual ${residual.toExponential(2)}.`,
            1,
            p ? 3 : 2,
        );
        if (residual < tolerance) {
            converged = true;
            yield emit(
                `Residual below tolerance, stop with eigenvalue ${rho.toFixed(8)}.`,
                2,
                p ? 3 : 2,
            );
            break;
        }

        if (usePreconditioner) {
            w = w.map((value, index) => value / (Math.abs(matrix[index]?.[index] ?? 1) || 1));
            yield emit("Precondition the residual with the diagonal of the matrix.", 3, p ? 3 : 2, {
                preconditioned: true,
            });
        } else {
            yield emit("No preconditioner requested, use the raw residual.", 3, p ? 3 : 2, {
                preconditioned: false,
            });
        }

        const columns = p ? [x, w, p] : [x, w];
        const basis = orthonormalize(columns);
        yield emit(`Build a subspace of dimension ${basis.length}.`, 4, basis.length);

        const projected = basis.map((column) =>
            basis.map((other) => dot(column, matVec(matrix, other))),
        );
        yield emit("Project the matrix onto the orthonormal basis.", 5, basis.length, {
            projected: projected.flat(),
        });

        const { values, vectors } = jacobiEigen(projected);
        let smallest = 0;
        for (let i = 1; i < values.length; i += 1) {
            if ((values[i] ?? 0) < (values[smallest] ?? 0)) smallest = i;
        }
        const coefficients = basis.map((_, row) => vectors[row]?.[smallest] ?? 0);
        const next = new Array<number>(n).fill(0);
        basis.forEach((column, index) => {
            const coefficient = coefficients[index] ?? 0;
            column.forEach((value, row) => {
                next[row] = (next[row] ?? 0) + coefficient * value;
            });
        });
        const nextLength = norm(next);
        const normalized = nextLength > 1e-12 ? next.map((value) => value / nextLength) : x;
        yield emit(
            `Solve the ${basis.length} by ${basis.length} Ritz problem, smallest value ${(values[smallest] ?? 0).toFixed(6)}.`,
            6,
            basis.length,
            { ritzValues: values },
        );

        p = w;
        x = normalized;
        rho = dot(x, matVec(matrix, x));
        residual = norm(matVec(matrix, x).map((value, index) => value - rho * (x[index] ?? 0)));
        yield emit(`Update the iterate and carry the residual as the next direction.`, 7, 3);
    }

    converged = residual < tolerance || converged;
    yield emit(
        `Done: eigenvalue estimate ${rho.toFixed(8)} with residual ${residual.toExponential(2)}.`,
        8,
        0,
        { done: true },
    );
}

/** The LOBPCG module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of trusting a single search direction, LOBPCG looks at three things at once: where the vector is, where the residual says it should move, and where it moved last time. It solves the eigenproblem exactly inside that tiny span, which gives the best vector available from those three. The span is refreshed each iteration, so the method behaves like a short-recurrence Krylov method with a locally optimal twist, and a preconditioner can be folded in cheaply.",
        invariants: [
            "The basis of the subspace is orthonormal.",
            "The Rayleigh quotient decreases monotonically to the smallest eigenvalue.",
            "The returned Ritz value is a lower bound only within the subspace; the residual measures how far it is from the true eigenpair.",
        ],
        correctness:
            "For any vector x the Rayleigh quotient x transpose A x over x transpose x lies between the extreme eigenvalues. Minimizing it over the current subspace gives the smallest Ritz pair, which is the best approximation available there. Because the subspace contains the previous iterate and a descent direction, the Ritz value is nonincreasing, and as the residual tends to zero the Ritz pair tends to an exact eigenpair. For a symmetric matrix the Jacobi rotations used on the projected problem are orthogonal similarity transforms, so the small eigenproblem is solved exactly.",
        complexityRationale:
            "Each iteration uses one matrix-vector product O(n^2), orthogonalization against at most three vectors O(n), projection O(n * m^2), and a tiny m by m Jacobi solve O(m^3) with m at most three. Storing the dense matrix is O(n^2) and the basis is O(n * m).",
        uses: [
            "Electronic structure calculations that need a few extreme eigenpairs of a large sparse matrix",
            "Spectral clustering and graph partitioning without forming a factorization",
            "Vibration analysis where only the lowest modes matter",
        ],
        references: [
            "Knyazev, Toward the Optimal Preconditioned Eigensolver: Locally Optimal Block Preconditioned Conjugate Gradient, 2001",
            "Golub and Van Loan, Matrix Computations, symmetric eigenproblems",
            "Saad, Numerical Methods for Large Eigenvalue Problems, 2011",
        ],
        workedExample:
            "For the tridiagonal matrix with twos on the diagonal and ones on the off-diagonal, the eigenvalues are 2 + 2 cos(k pi / 4), namely 3.414, 2, and 0.586. Starting from (1,1,1), the first residual is nonzero, and after the Rayleigh-Ritz step over three directions the subspace already spans the whole space, so the estimate lands on 0.5858 with a residual near machine precision.",
    },
    id: "lobpcg",
    name: "LOBPCG",
    category: "numerical-optimization",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: {
        matrix: [
            [2, 1, 0],
            [1, 2, 1],
            [0, 1, 2],
        ],
        start: [1, 1, 1],
        iterations: 30,
        tolerance: 1e-8,
        precondition: true,
    },
    visualType: "array",
    run,
    pseudocode: [
        "start from a normalized vector and the symmetric matrix",
        "compute the Rayleigh quotient and the residual",
        "stop when the residual norm is below tolerance",
        "optionally precondition the residual with the diagonal",
        "build the subspace from the vector, residual, and previous direction",
        "project the matrix onto an orthonormal basis of that subspace",
        "solve the small eigenproblem and take its smallest Ritz pair",
        "update the vector and carry the residual as the next direction",
        "done: report the eigenvalue estimate and residual",
    ],
};

export default module;
