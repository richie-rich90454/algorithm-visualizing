/**
 * davidson-method.ts - Davidson's Subspace Eigensolver
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Davidson's method finds an eigenpair of a symmetric matrix by growing a
 * small subspace one direction at a time. Each iteration computes a Ritz pair
 * from the current subspace, forms the residual, and preconditions it with an
 * approximation of (A - theta I) inverse before adding it to the subspace.
 * The preconditioner makes it converge much faster than plain subspace
 * iteration when the matrix is strongly diagonal, which is why it is a
 * workhorse in electronic-structure codes.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This is a dense, deterministic implementation for small symmetric matrices.
 * It does not use a sparse matrix format, does not restart with deflation of
 * several eigenpairs, and the preconditioner is only the diagonal of A. The
 * projected eigenproblem is solved exactly by Jacobi rotations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^3 + k^2 n) per iteration for subspace size k and dimension n
 *   Space: O(k n) for the subspace and its image
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per component of the current Ritz vector.
 *   - meta tracks the Ritz value, residual norm, and subspace dimension.
 *   - The final frame is green and reports the converged eigenpair.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DavidsonInput {
    matrix?: number[][];
    start?: number[];
    target?: "lowest" | "largest";
    maxIterations?: number;
    tolerance?: number;
}

const DEFAULT_MATRIX = [
    [2, -1, 0, 0],
    [-1, 2, -1, 0],
    [0, -1, 2, -1],
    [0, 0, -1, 2],
];

function dot(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < a.length; i += 1) {
        sum += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return sum;
}

function norm(a: number[]): number {
    return Math.sqrt(dot(a, a));
}

function matVec(matrix: number[][], vector: number[]): number[] {
    const n = matrix.length;
    const out: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const row = matrix[i] ?? [];
        let sum = 0;
        for (let j = 0; j < n; j += 1) {
            sum += (row[j] ?? 0) * (vector[j] ?? 0);
        }
        out.push(sum);
    }
    return out;
}

/** Remove the components of w along the columns of V, twice for stability. */
function orthogonalize(w: number[], basis: number[][]): number[] {
    const out = w.slice();
    for (let pass = 0; pass < 2; pass += 1) {
        for (const column of basis) {
            const projection = dot(out, column);
            for (let i = 0; i < out.length; i += 1) {
                out[i] = (out[i] ?? 0) - projection * (column[i] ?? 0);
            }
        }
    }
    return out;
}

interface JacobiResult {
    values: number[];
    vectors: number[][];
}

/** Cyclic Jacobi eigenvalue solver for a small symmetric matrix. */
function jacobiEigen(matrix: number[][]): JacobiResult {
    const m = matrix.length;
    const A = matrix.map((row) => row.slice());
    const V: number[][] = Array.from({ length: m }, (_, i) =>
        Array.from({ length: m }, (_, j) => (i === j ? 1 : 0)),
    );

    for (let sweep = 0; sweep < 60; sweep += 1) {
        let off = 0;
        for (let p = 0; p < m; p += 1) {
            for (let q = p + 1; q < m; q += 1) {
                off += (A[p]?.[q] ?? 0) ** 2;
            }
        }
        if (off < 1e-20) break;

        for (let p = 0; p < m; p += 1) {
            for (let q = p + 1; q < m; q += 1) {
                const apq = A[p]?.[q] ?? 0;
                if (Math.abs(apq) < 1e-15) continue;
                const theta = ((A[q]?.[q] ?? 0) - (A[p]?.[p] ?? 0)) / (2 * apq);
                const sign = theta >= 0 ? 1 : -1;
                const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;

                for (let k = 0; k < m; k += 1) {
                    const akp = A[k]?.[p] ?? 0;
                    const akq = A[k]?.[q] ?? 0;
                    (A[k] as number[])[p] = c * akp - s * akq;
                    (A[k] as number[])[q] = s * akp + c * akq;
                }
                for (let k = 0; k < m; k += 1) {
                    const apk = A[p]?.[k] ?? 0;
                    const aqk = A[q]?.[k] ?? 0;
                    (A[p] as number[])[k] = c * apk - s * aqk;
                    (A[q] as number[])[k] = s * apk + c * aqk;
                }
                for (let k = 0; k < m; k += 1) {
                    const vkp = V[k]?.[p] ?? 0;
                    const vkq = V[k]?.[q] ?? 0;
                    (V[k] as number[])[p] = c * vkp - s * vkq;
                    (V[k] as number[])[q] = s * vkp + c * vkq;
                }
            }
        }
    }

    return {
        values: Array.from({ length: m }, (_, i) => A[i]?.[i] ?? 0),
        vectors: V,
    };
}

function makeBars(vector: number[], highlight: number, done: boolean): VisualEntity[] {
    return vector.map((value, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === highlight) state = "comparing";
        return {
            id: `vec-${index}`,
            type: "bar" as const,
            label: value.toFixed(5),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, component: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DavidsonInput | null) ?? {};
    const rawMatrix =
        Array.isArray(task.matrix) && task.matrix.length > 0 ? task.matrix : DEFAULT_MATRIX;
    const n = rawMatrix.length;
    const matrix: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            const value = rawMatrix[i]?.[j];
            return typeof value === "number" && Number.isFinite(value) ? value : 0;
        }),
    );
    const target = task.target === "largest" ? "largest" : "lowest";
    // Davidson's diagonal preconditioner is designed for the smallest
    // eigenvalue, so the largest case is solved as the smallest of -A.
    const work = target === "largest" ? matrix.map((row) => row.map((value) => -value)) : matrix;
    const shown = (value: number): number => (target === "largest" ? -value : value);
    const tolerance =
        typeof task.tolerance === "number" && task.tolerance > 0 ? task.tolerance : 1e-9;
    const maxIterations = Math.max(
        1,
        Math.min(30, typeof task.maxIterations === "number" ? Math.floor(task.maxIterations) : 15),
    );
    const maxSubspace = Math.min(8, n + 2);

    const startRaw = Array.isArray(task.start) ? task.start : Array.from({ length: n }, () => 1);
    let start = Array.from({ length: n }, (_, i) => {
        const value = startRaw[i];
        return typeof value === "number" && Number.isFinite(value) ? value : 1;
    });
    if (norm(start) < 1e-12) start = Array.from({ length: n }, (_, i) => (i === 0 ? 1 : 0));
    const startNorm = norm(start);
    let v = start.map((value) => value / startNorm);
    let Av = matVec(work, v);

    const basis: number[][] = [v.slice()];
    const image: number[][] = [Av.slice()];

    const meta = (
        iteration: number,
        ritz: number,
        residual: number,
        converged: boolean,
        extra: Record<string, number | boolean | number[]> = {},
    ) => ({
        iteration,
        ritz: target === "largest" ? -ritz : ritz,
        residual,
        converged,
        target,
        dimension: n,
        subspace: basis.length,
        vector: v.slice(),
        ...extra,
    });

    let step = 0;
    let theta = dot(v, Av);
    yield {
        stepNumber: step,
        entities: makeBars(v, -1, false),
        edges: [],
        description: `Starting Davidson with a normalized vector of dimension ${n} and a one-dimensional subspace.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(0, theta, norm(Av.map((x, i) => x - theta * (v[i] ?? 0))), false),
    };
    step += 1;

    let converged = false;
    let iteration = 0;
    for (; iteration < maxIterations; iteration += 1) {
        theta = dot(v, Av) / Math.max(1e-300, dot(v, v));
        const residual = Av.map((value, i) => value - theta * (v[i] ?? 0));
        const residualNorm = norm(residual);
        yield {
            stepNumber: step,
            entities: makeBars(v, -1, false),
            edges: [],
            description: `Iteration ${iteration + 1}: Rayleigh quotient theta = v^T A v = ${shown(theta).toFixed(9)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta(iteration + 1, theta, residualNorm, false),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(residual, -1, false),
            edges: [],
            description: `Residual r = A v - theta v has norm ${residualNorm.toExponential(3)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta(iteration + 1, theta, residualNorm, false),
        };
        step += 1;

        converged = residualNorm < tolerance;
        yield {
            stepNumber: step,
            entities: makeBars(v, -1, converged),
            edges: [],
            description: converged
                ? `Residual ${residualNorm.toExponential(3)} is below tolerance ${tolerance.toExponential(1)}; stop.`
                : `Residual ${residualNorm.toExponential(3)} is above tolerance ${tolerance.toExponential(1)}; continue.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta(iteration + 1, theta, residualNorm, converged),
        };
        step += 1;
        if (converged) break;

        const preconditioned = residual.map((value, i) => {
            const shift = (work[i]?.[i] ?? 0) - theta;
            return Math.abs(shift) < 1e-10 ? value : value / shift;
        });
        yield {
            stepNumber: step,
            entities: makeBars(preconditioned, -1, false),
            edges: [],
            description: `Precondition r with the diagonal approximation M = diag(A) - theta I.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta(iteration + 1, theta, residualNorm, false),
        };
        step += 1;

        let direction = orthogonalize(preconditioned, basis);
        let directionNorm = norm(direction);
        if (directionNorm < 1e-12) {
            // The preconditioned residual was already inside the subspace; use
            // the coordinate direction that adds the most new information.
            for (let i = 0; i < n; i += 1) {
                const coordinate = Array.from({ length: n }, (_, j) => (j === i ? 1 : 0));
                const candidate = orthogonalize(coordinate, basis);
                const candidateNorm = norm(candidate);
                if (candidateNorm > directionNorm) {
                    direction = candidate;
                    directionNorm = candidateNorm;
                }
            }
        }
        yield {
            stepNumber: step,
            entities: makeBars(direction, -1, false),
            edges: [],
            description: `Orthonormalize the direction against all ${basis.length} subspace vector(s); norm ${directionNorm.toExponential(3)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta(iteration + 1, theta, residualNorm, false),
        };
        step += 1;

        if (directionNorm < 1e-12) {
            break;
        }
        const unit = direction.map((value) => value / directionNorm);
        basis.push(unit);
        image.push(matVec(work, unit));
        yield {
            stepNumber: step,
            entities: makeBars(unit, basis.length - 1, false),
            edges: [],
            description: `Expand the subspace to dimension ${basis.length} with the normalized direction.`,
            codeLineNumber: 6,
            layout: "array",
            meta: meta(iteration + 1, theta, residualNorm, false),
        };
        step += 1;

        const m = basis.length;
        const projected: number[][] = Array.from({ length: m }, (_, i) =>
            Array.from({ length: m }, (_, j) => dot(basis[i] ?? [], image[j] ?? [])),
        );
        const { values, vectors } = jacobiEigen(projected);
        let best = 0;
        for (let k = 1; k < values.length; k += 1) {
            const candidate = values[k] ?? 0;
            const current = values[best] ?? 0;
            if (candidate < current) best = k;
        }
        const coefficients = Array.from({ length: m }, (_, i) => vectors[i]?.[best] ?? 0);
        v = Array.from({ length: n }, (_, i) =>
            coefficients.reduce(
                (sum, coeff, k) => sum + coeff * ((basis[k]?.[i] ?? 0) as number),
                0,
            ),
        );
        Av = Array.from({ length: n }, (_, i) =>
            coefficients.reduce(
                (sum, coeff, k) => sum + coeff * ((image[k]?.[i] ?? 0) as number),
                0,
            ),
        );
        const vNorm = norm(v);
        if (vNorm > 1e-12) {
            v = v.map((value) => value / vNorm);
            Av = Av.map((value) => value / vNorm);
        }
        const ritzValue = values[best] ?? theta;
        yield {
            stepNumber: step,
            entities: makeBars(v, best, false),
            edges: [],
            description: `Solve the ${m} by ${m} projected problem: target Ritz value ${shown(ritzValue).toFixed(9)}.`,
            codeLineNumber: 7,
            layout: "array",
            meta: meta(iteration + 1, ritzValue, residualNorm, false, { subspaceDimension: m }),
        };
        step += 1;

        if (basis.length >= maxSubspace) {
            basis.length = 0;
            image.length = 0;
            basis.push(v.slice());
            image.push(Av.slice());
        }
    }

    const finalTheta = dot(v, Av);
    const finalResidual = norm(Av.map((value, i) => value - finalTheta * (v[i] ?? 0)));
    yield {
        stepNumber: step,
        entities: makeBars(v, -1, true),
        edges: [],
        description: converged
            ? `Converged to eigenvalue ${shown(finalTheta).toFixed(10)} with residual ${finalResidual.toExponential(3)} after ${iteration + 1} iteration(s).`
            : `Stopped after ${maxIterations} iteration(s) at eigenvalue ${shown(finalTheta).toFixed(10)} with residual ${finalResidual.toExponential(3)}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: meta(iteration + 1, finalTheta, finalResidual, converged, { eigenvector: v.slice() }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Power iteration only ever looks along one vector, so it converges at a rate fixed by the gap between the two largest eigenvalues. Davidson instead keeps a small collection of directions and extracts the best combination of them each round. The new direction is the leftover part of A times the current vector that the subspace cannot explain, divided by a cheap approximation of how hard A is to invert near the current eigenvalue. When that approximation is good, the subspace learns the eigenvector in a handful of rounds.",
        invariants: [
            "Every vector added to the subspace is orthogonal to the previous ones.",
            "The Ritz value is the Rayleigh quotient of the best vector in the current subspace.",
            "The residual is zero exactly when the Ritz pair is an eigenpair of A.",
        ],
        correctness:
            "For a symmetric matrix the best approximation to an eigenvector inside a subspace is the Ritz vector obtained by diagonalizing the projected matrix V^T A V. The residual r = A v - theta v measures how far that pair is from an eigenpair, and its norm bounds the distance to the nearest eigenvalue. Adding a direction with a component along the missing eigenvector strictly enlarges the subspace, so the minimum residual over the subspace cannot increase. Once the residual falls below tolerance, the pair satisfies the eigen equation to that accuracy. The preconditioner only changes which direction is added, never the exactness of the Ritz extraction, so it affects speed but not correctness.",
        complexityRationale:
            "Forming the image of a new direction costs one matrix-vector product, O(n^2) for a dense matrix. Orthogonalizing against k vectors and building the k by k projected matrix cost O(k^2 n) and O(k^3) for the Jacobi diagonalization. Storing k directions and their images needs O(k n) space. Because k stays bounded by a small cap, the cost per iteration is dominated by the matrix-vector product.",
        uses: [
            "Electronic-structure and quantum-chemistry eigenvalue problems",
            "Vibrational analysis of large sparse symmetric matrices",
            "Any setting where a cheap diagonal preconditioner is available",
        ],
        references: [
            "Davidson, The iterative calculation of a few of the lowest eigenvalues and corresponding eigenvectors of large real-symmetric matrices, 1975",
            "Saad, Numerical Methods for Large Eigenvalue Problems, Chapter 7",
            "Golub and Van Loan, Matrix Computations, Chapter 8",
        ],
        workedExample:
            "For the tridiagonal matrix with twos on the diagonal and minus ones off it, the lowest eigenvalue of the 4 by 4 case is 2 minus 2 cos(pi/5), about 0.382. Starting from the all-ones vector, the first Rayleigh quotient is already 1.0 because the row sums are one for the interior rows. The preconditioned residual is largest in the middle, so the subspace quickly picks up the humped eigenvector and the Ritz value drops toward 0.382 within a few expansions.",
    },
    id: "davidson-method",
    name: "Davidson Method",
    category: "numerical-optimization",
    complexity: { time: "O(k^2 n + k^3) per iteration", space: "O(k n)" },
    defaultInput: { target: "lowest" },
    visualType: "array",
    run,
    pseudocode: [
        "normalize the starting vector and set the subspace to that one direction",
        "compute the Rayleigh quotient theta = v^T A v",
        "form the residual r = A v - theta v",
        "if the residual norm is below tolerance, stop with the Ritz pair",
        "precondition r by the diagonal approximation M = diag(A) - theta I",
        "orthonormalize the preconditioned vector against the subspace",
        "expand the subspace with the new direction and store its image",
        "solve the small projected eigenproblem and select the target Ritz pair",
        "done: report the converged eigenvalue and eigenvector",
    ],
};

export default module;
