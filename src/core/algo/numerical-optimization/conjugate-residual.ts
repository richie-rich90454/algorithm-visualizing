/**
 * conjugate-residual.ts - Conjugate Residual Method
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The conjugate residual method solves a symmetric linear system A x = b by
 * building a Krylov subspace and, at every step, minimizing the Euclidean norm
 * of the residual over that subspace. Unlike conjugate gradients, which
 * minimizes the A-norm of the error, this needs only A to be symmetric, and the
 * residual norm decreases monotonically even for indefinite systems. Search
 * directions are A-conjugate: p_i^T A p_j = 0 for i different from j.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) per iteration for a dense n by n matrix
 *   Space: O(n^2) for the matrix plus O(n) for the vectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per iteration, height equal to the residual norm.
 *   - The newest bar is yellow and the converged final state is green.
 *   - The metadata reports alpha, beta, and the solution vector.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export type Vector = number[];

export function dot(a: Vector, b: Vector): number {
    let total = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) total += (a[i] ?? 0) * (b[i] ?? 0);
    return total;
}

export function norm(vector: Vector): number {
    return Math.sqrt(dot(vector, vector));
}

export function matVec(matrix: number[][], vector: Vector): Vector {
    return matrix.map((row) => dot(row, vector));
}

export interface CrStep {
    iteration: number;
    residualNorm: number;
    alpha: number;
    beta: number;
}

export interface CrResult {
    solution: Vector;
    iterations: number;
    converged: boolean;
    history: CrStep[];
}

/** Run conjugate residuals on A x = b. */
export function conjugateResidual(
    matrix: number[][],
    rhs: Vector,
    initial?: Vector,
    tolerance = 1e-10,
    maxIterations = 50,
): CrResult {
    const size = rhs.length;
    let x: Vector = initial ? [...initial] : Array.from({ length: size }, () => 0);
    let r: Vector = rhs.map((value, index) => value - dot(matrix[index] ?? [], x));
    let p: Vector = [...r];
    let Ap: Vector = matVec(matrix, p);
    let Ar: Vector = matVec(matrix, r);
    let rho = dot(r, Ar);
    const history: CrStep[] = [];
    let converged = false;

    for (let iteration = 0; iteration < maxIterations; iteration += 1) {
        const residualNorm = norm(r);
        const denominator = dot(Ap, Ap);
        if (residualNorm <= tolerance || denominator <= 1e-30) {
            history.push({ iteration, residualNorm, alpha: 0, beta: 0 });
            converged = residualNorm <= tolerance;
            break;
        }
        const alpha = rho / denominator;
        x = x.map((value, index) => value + alpha * (p[index] ?? 0));
        r = r.map((value, index) => value - alpha * (Ap[index] ?? 0));
        Ar = matVec(matrix, r);
        const rhoNext = dot(r, Ar);
        const beta = Math.abs(rho) > 1e-30 ? rhoNext / rho : 0;
        p = r.map((value, index) => value + beta * (p[index] ?? 0));
        Ap = Ar.map((value, index) => value + beta * (Ap[index] ?? 0));
        rho = rhoNext;
        const nextNorm = norm(r);
        history.push({ iteration, residualNorm: nextNorm, alpha, beta });
        if (nextNorm <= tolerance) {
            converged = true;
            break;
        }
    }

    return { solution: x, iterations: history.length, converged, history };
}

const DEFAULT_MATRIX = [
    [4, 1, 0],
    [1, 3, 1],
    [0, 1, 2],
];
const DEFAULT_RHS = [1, 2, 3];

/** Bars for the residual history. */
function makeBars(history: CrStep[], done: boolean): VisualEntity[] {
    return history.map((entry, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === history.length - 1) state = "comparing";
        return {
            id: `bar-${index}`,
            type: "bar",
            label: entry.residualNorm.toExponential(3),
            value: entry.residualNorm,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { iteration: entry.iteration, residualNorm: entry.residualNorm },
        };
    });
}

/** The conjugate residual generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            matrix?: number[][];
            rhs?: number[];
            initial?: number[];
            tolerance?: number;
            maxIterations?: number;
        } | null) ?? {};
    const matrix =
        Array.isArray(task.matrix) && task.matrix.length > 0 ? task.matrix : DEFAULT_MATRIX;
    const rhs =
        Array.isArray(task.rhs) && task.rhs.length === matrix.length ? task.rhs : DEFAULT_RHS;
    const initial =
        Array.isArray(task.initial) && task.initial.length === rhs.length
            ? task.initial
            : undefined;
    const tolerance =
        typeof task.tolerance === "number" && task.tolerance > 0 ? task.tolerance : 1e-10;
    const maxIterations =
        typeof task.maxIterations === "number" ? Math.max(1, Math.floor(task.maxIterations)) : 20;
    const result = conjugateResidual(matrix, rhs, initial, tolerance, maxIterations);

    let step = 0;
    const frame = (
        description: string,
        line: number,
        history: CrStep[],
        done: boolean,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(history, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            size: rhs.length,
            iterations: history.length,
            residualNorm: history[history.length - 1]?.residualNorm ?? 0,
            converged: result.converged,
            solution: result.solution,
            ...extra,
        },
    });

    yield frame("Start from x0 with r = b - A x, p = r, and Ap = A p.", 0, [], false, {
        alpha: 0,
        beta: 0,
    });

    for (let index = 0; index < result.history.length; index += 1) {
        const entry = result.history[index]!;
        const prefix = result.history.slice(0, index + 1);
        yield frame(`Iteration ${entry.iteration}: begin the Krylov step.`, 1, prefix, false);
        yield frame(
            `alpha = (r, A r) / (Ap, Ap) = ${entry.alpha.toExponential(4)}.`,
            2,
            prefix,
            false,
            { alpha: entry.alpha },
        );
        yield frame("Update x = x + alpha p.", 3, prefix, false, { alpha: entry.alpha });
        yield frame("Update r = r - alpha Ap.", 4, prefix, false, { alpha: entry.alpha });
        yield frame(
            `beta = (r, A r) / (previous r, A r) = ${entry.beta.toExponential(4)}.`,
            5,
            prefix,
            false,
            {
                beta: entry.beta,
            },
        );
        yield frame("Update p = r + beta p and Ap = A r + beta Ap.", 6, prefix, false, {
            beta: entry.beta,
        });
        yield frame(
            entry.residualNorm <= tolerance
                ? `Residual norm ${entry.residualNorm.toExponential(3)} is below tolerance; stop.`
                : `Residual norm ${entry.residualNorm.toExponential(3)} is still above tolerance; continue.`,
            7,
            prefix,
            false,
        );
    }

    yield frame(
        result.converged
            ? `Done: converged to x = [${result.solution.map((value) => value.toFixed(6)).join(", ")}] with residual ${result.history[result.history.length - 1]?.residualNorm.toExponential(3)}.`
            : `Done: stopped after ${result.iterations} iteration(s) without meeting the tolerance.`,
        8,
        result.history,
        true,
    );
}

const module: AlgorithmModule = {
    id: "conjugate-residual",
    name: "Conjugate Residual Method",
    category: "numerical-optimization",
    complexity: { time: "O(n^2) per iteration", space: "O(n^2 + n)" },
    defaultInput: {
        matrix: DEFAULT_MATRIX,
        rhs: DEFAULT_RHS,
        initial: [0, 0, 0],
        tolerance: 1e-10,
        maxIterations: 20,
    },
    visualType: "array",
    run,
    pseudocode: [
        "set x = x0, r = b - A x, p = r, and Ap = A p",
        "repeat until the residual is small",
        "alpha = (r, A r) / (Ap, Ap)",
        "x = x + alpha p",
        "r = r - alpha Ap",
        "beta = (r, A r) / (previous r, A r)",
        "p = r + beta p and Ap = A r + beta Ap",
        "stop when the residual norm is below the tolerance",
        "done: report the solution and the residual norm",
    ],
    education: {
        intuition:
            "Think of the residual as the part of b the current solution still fails to explain. Each step moves along a direction that stays orthogonal, in the A inner product, to every earlier direction, so the residual can only shrink. The step length is chosen to make the new residual as short as possible, which is why the residual norm never increases.",
        invariants: [
            "The residual is always b - A x for the current x.",
            "Search directions are mutually A-conjugate: p_i^T A p_j = 0 for i different from j.",
            "The residual norm is non-increasing from one iteration to the next.",
            "In exact arithmetic the method terminates in at most n steps for an n by n symmetric matrix.",
        ],
        correctness:
            "At each step x + alpha p minimizes the residual norm over the affine line, because alpha = (r, A p)/(A p, A p) sets the derivative of ||r - alpha A p||^2 to zero. A-conjugacy of the directions keeps the residuals mutually orthogonal and makes the minimization over the whole Krylov subspace consistent with the one-dimensional choices, so the residual is optimal over span{b - A x0, A(b - A x0), ...}. A symmetric matrix has at most n distinct Krylov dimensions, so the residual reaches zero in at most n steps in exact arithmetic.",
        complexityRationale:
            "Each iteration performs one matrix-vector product with a dense n by n matrix, costing O(n^2), plus a constant number of O(n) vector operations. Storing the matrix is O(n^2) and the working vectors are O(n).",
        uses: [
            "Solving large symmetric indefinite linear systems",
            "Inner solves in optimization and Newton-Krylov methods",
            "Discretized elliptic partial differential equations where CG assumptions fail",
        ],
        references: [
            "Hestenes and Stiefel, Methods of Conjugate Gradients for Solving Linear Systems, 1952",
            "Saad, Iterative Methods for Sparse Linear Systems, 2nd edition, 2003",
        ],
        workedExample:
            "On the 3 by 3 system with matrix rows (4,1,0), (1,3,1), (0,1,2) and right side (1,2,3), starting at zero, the first residual is (1,2,3) with norm about 3.742. Two Krylov steps already cut the residual norm by many orders of magnitude because the dimension is three, and the third step reaches the tolerance.",
    },
};

export default module;
