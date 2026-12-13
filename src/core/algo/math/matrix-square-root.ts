/**
 * matrix-square-root.ts - Principal square root by the Denman-Beavers iteration.
 *
 * For a matrix A with no eigenvalues on the negative real axis, the coupled
 * iteration
 *
 *   Y[0] = A,  Z[0] = I
 *   Y[k+1] = (Y[k] + Z[k]^-1) / 2
 *   Z[k+1] = (Z[k] + Y[k]^-1) / 2
 *
 * converges quadratically: Y goes to the principal square root of A and Z to
 * its inverse. Each half step is a matrix inverse, computed here with Gauss-
 * Jordan elimination and partial pivoting.
 *
 *   Time:  O(iterations * n^3)
 *   Space: O(n^2) for the matrices
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

const TOLERANCE = 1e-12;
const MAX_ITERATIONS = 25;

function isMatrix(value: unknown): value is Matrix {
    return (
        Array.isArray(value) &&
        value.length > 0 &&
        value.every(
            (row) =>
                Array.isArray(row) &&
                row.length === value.length &&
                row.every((entry) => typeof entry === "number" && Number.isFinite(entry)),
        )
    );
}

function identity(n: number): Matrix {
    return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
}

function inverse(matrix: Matrix): Matrix | null {
    const n = matrix.length;
    const augmented: Matrix = matrix.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(augmented[row]?.[col] ?? 0) > Math.abs(augmented[pivot]?.[col] ?? 0)) pivot = row;
        }
        if (Math.abs(augmented[pivot]?.[col] ?? 0) < 1e-14) return null;
        [augmented[col], augmented[pivot]] = [augmented[pivot] as number[], augmented[col] as number[]];
        const divisor = augmented[col]?.[col] ?? 1;
        for (let j = 0; j < 2 * n; j += 1) {
            augmented[col]![j] = (augmented[col]![j] as number) / divisor;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = augmented[row]?.[col] ?? 0;
            if (factor === 0) continue;
            for (let j = 0; j < 2 * n; j += 1) {
                augmented[row]![j] = (augmented[row]![j] as number) - factor * (augmented[col]![j] as number);
            }
        }
    }
    return augmented.map((row) => row.slice(n));
}

function average(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => (value + (b[i]?.[j] ?? 0)) / 2));
}

function maxChange(a: Matrix, b: Matrix): number {
    let delta = 0;
    a.forEach((row, i) => row.forEach((value, j) => {
        delta = Math.max(delta, Math.abs(value - (b[i]?.[j] ?? 0)));
    }));
    return delta;
}

function format(value: number): string {
    return Math.abs(value) < 1e-10 ? "0" : value.toFixed(6);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: unknown } | null) ?? {};
    const source = task.matrix ?? [
        [4, 1],
        [1, 3],
    ];

    let step = 0;
    let iteration = 0;
    let delta = Number.POSITIVE_INFINITY;

    const frame = (
        description: string,
        codeLineNumber: number,
        y: Matrix,
        z: Matrix,
        state: EntityState = "idle",
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const n = y.length;
        const entities: VisualEntity[] = [];
        const push = (matrix: Matrix, block: string, rowOffset: number): void => {
            matrix.forEach((row, i) => row.forEach((value, j) => {
                entities.push({
                    id: `${block}-${i}-${j}`,
                    type: "cell" as const,
                    label: `${block}[${i},${j}]=${format(value)}`,
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: rowOffset + i, col: j, block },
                });
            }));
        };
        push(y, "Y", 0);
        push(z, "Z", n);
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: 2 * n,
                cols: n,
                iteration,
                delta: Number.isFinite(delta) ? delta : -1,
                y: y.flat(),
                z: z.flat(),
                ...meta,
            },
        };
    };

    if (!isMatrix(source)) {
        yield frame(
            "The input must be a non-empty square matrix of finite numbers.",
            0,
            [[0]],
            [[0]],
            "error",
            { valid: false },
        );
        return;
    }

    const n = source.length;
    if (n > 4) {
        yield frame("Matrices larger than 4 by 4 are not visualized.", 0, source, identity(n), "error", {
            valid: false,
        });
        return;
    }

    let y: Matrix = source.map((row) => [...row]);
    let z: Matrix = identity(n);
    yield frame(`Start with Y = A and Z = the ${n} by ${n} identity matrix.`, 0, y, z);

    for (let k = 0; k < MAX_ITERATIONS; k += 1) {
        iteration = k + 1;

        const zInverse = inverse(z);
        if (zInverse === null) {
            yield frame("Z is singular, so the iteration cannot continue.", 1, y, z, "error", { valid: false });
            return;
        }
        yield frame(`Iteration ${iteration}: invert Z.`, 1, y, z, "comparing", {
            zInverse: zInverse.flat(),
        });

        const yNext = average(y, zInverse);
        yield frame(`Set Y to the average of Y and the inverse of Z.`, 2, yNext, z, "comparing");

        const yInverse = inverse(y);
        if (yInverse === null) {
            yield frame("Y is singular, so the iteration cannot continue.", 3, y, z, "error", { valid: false });
            return;
        }
        yield frame(`Invert the current Y.`, 3, y, z, "comparing", { yInverse: yInverse.flat() });

        const zNext = average(z, yInverse);
        yield frame(`Set Z to the average of Z and the inverse of Y.`, 4, yNext, zNext, "comparing");

        delta = maxChange(yNext, y);
        y = yNext;
        z = zNext;
        const converged = delta < TOLERANCE;
        yield frame(
            converged
                ? `The largest change is ${delta.toExponential(3)}, below the tolerance, so the iteration stops.`
                : `The largest change is ${delta.toExponential(3)}, still above the tolerance.`,
            5,
            y,
            z,
            converged ? "sorted" : "comparing",
        );
        if (converged) break;
    }

    const squared = y.map((row, i) => row.map((_, j) => row.reduce((sum, value, k) => sum + value * (y[k]?.[j] ?? 0), 0)));
    const residual = maxChange(squared, source);
    yield frame(
        `Done: Y is the principal square root, with residual ${residual.toExponential(3)} against A.`,
        6,
        y,
        z,
        "sorted",
        { valid: true, result: y.flat(), residual },
    );
}

const module: AlgorithmModule = {
    id: "matrix-square-root",
    name: "Matrix Square Root",
    category: "math",
    complexity: { time: "O(iterations * n^3)", space: "O(n^2)" },
    defaultInput: {
        matrix: [
            [4, 1],
            [1, 3],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with Y = A and Z = the identity matrix",
        "invert the current Z",
        "set the next Y to the average of Y and that inverse",
        "invert the current Y",
        "set the next Z to the average of Z and that inverse",
        "stop when the entries change by less than the tolerance",
        "done: Y is the principal square root of A",
    ],
    education: {
        intuition:
            "The scalar square root can be written as the fixed point of y = (y + a/y)/2, Newton's iteration. Denman and Beavers lifted that idea to matrices by carrying two coupled matrices: Y approaches the square root while Z approaches its inverse. Averaging each matrix with the inverse of the other keeps the pair mutually consistent and gives quadratic convergence.",
        invariants: [
            "Y times Z stays close to the identity throughout the iteration.",
            "For a symmetric positive definite A, every Y and Z remains symmetric positive definite.",
            "The largest entrywise change decreases quadratically near the fixed point.",
            "The residual Y squared minus A shrinks with the change.",
        ],
        correctness:
            "At a fixed point the update equations give Y = Z^-1 and Z = Y^-1, so Y^2 = A. The iteration is the Newton method for the matrix equation Y^2 - A = 0 written in coupled form, and its quadratic convergence follows from the standard Newton error expansion. When A has no eigenvalues on the negative real axis, the limit is the principal square root, the one whose eigenvalues lie in the right half plane.",
        complexityRationale:
            "Each iteration performs two matrix inversions, each O(n^3) by Gauss-Jordan elimination, and a constant number of O(n^2) matrix operations. With a bounded number of iterations the total is O(iterations * n^3), and storing four n by n matrices is O(n^2).",
        uses: [
            "Computing the polar decomposition and orthogonal Procrustes solutions",
            "Kalman filtering and covariance matrix transformations",
            "Continuous-time Markov chains and matrix geometric means",
            "Computer graphics transformations and shape interpolation",
        ],
        references: [
            "Denman and Beavers, The matrix sign function and computations in systems, Applied Mathematics and Computation (1976)",
            "Higham, Functions of Matrices: Theory and Computation, SIAM (2008)",
            "Björck and Hammarling, A Schur method for the square root of a matrix, Linear Algebra and its Applications (1983)",
        ],
        workedExample:
            "For A = [[4,1],[1,3]], the first step inverts Z = I to get I, so Y becomes [[2.5,0.5],[0.5,2]]. Inverting that Y and averaging with Z gives the next Z, and after a few steps Y converges to [[1.9816,0.2708],[0.2708,1.7108]], which squares back to A.",
    },
};

export default module;
