/**
 * canonical-polyadic-decomposition.ts - CP / PARAFAC Tensor Factorization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CP decomposition writes a third-order tensor X as a sum of R rank-one
 * components:
 *
 *     X[i][j][k] = sum over r of lambda[r] * A[i][r] * B[j][r] * C[k][r].
 *
 * Unlike Tucker's core tensor, CP keeps no interactions between different
 * ranks: every component is a single outer product of three vectors. The
 * factors are fitted by alternating least squares (ALS). Fixing B and C, the
 * mode-1 problem is a linear least-squares fit for A, solved through the
 * Khatri-Rao product and a small R-by-R Gram inverse. The three updates repeat
 * until the reconstruction error stops improving.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sweeps * R^2 * (I + J + K) + sweeps * I * J * K * R)
 *   Space: O(I*J*K + R * (I + J + K))
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells show the current A, B, and C factor matrices side by side.
 *   - The matrix being updated is yellow; already updated matrices are green.
 *   - meta carries the factors, weights, and error so reconstruction can be
 *     checked independently.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Tensor = number[][][];

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Gram matrix P^T P. */
function gram(matrix: number[][]): number[][] {
    const rank = matrix[0]?.length ?? 0;
    const out = Array.from({ length: rank }, () => new Array<number>(rank).fill(0));
    for (const row of matrix) {
        for (let r = 0; r < rank; r += 1) {
            for (let s = 0; s < rank; s += 1) {
                out[r]![s] = (out[r]![s] ?? 0) + (row[r] ?? 0) * (row[s] ?? 0);
            }
        }
    }
    return out;
}

/** Elementwise product of two square matrices. */
function hadamard(left: number[][], right: number[][]): number[][] {
    const size = left.length;
    return Array.from({ length: size }, (_unused, r) =>
        Array.from({ length: size }, (_unused2, s) => (left[r]?.[s] ?? 0) * (right[r]?.[s] ?? 0)),
    );
}

/** Inverse of a small square matrix by Gauss-Jordan with partial pivoting. */
function invert(matrix: number[][]): number[][] {
    const size = matrix.length;
    const work = matrix.map((row, r) => [
        ...row,
        ...Array.from({ length: size }, (_unused, c) => (r === c ? 1 : 0)),
    ]);
    for (let col = 0; col < size; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < size; row += 1) {
            if (Math.abs(work[row]?.[col] ?? 0) > Math.abs(work[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const pivotRow = work[pivot];
        const currentRow = work[col];
        if (!pivotRow || !currentRow) {
            continue;
        }
        work[pivot] = currentRow;
        work[col] = pivotRow;
        const scale = work[col]?.[col] ?? 0;
        if (Math.abs(scale) < 1e-12) {
            continue;
        }
        work[col] = (work[col] ?? []).map((value) => value / scale);
        for (let row = 0; row < size; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = work[row]?.[col] ?? 0;
            if (factor === 0) {
                continue;
            }
            work[row] = (work[row] ?? []).map(
                (value, c) => value - factor * (work[col]?.[c] ?? 0),
            );
        }
    }
    return work.map((row) => row.slice(size));
}

/** Multiply a matrix by a vector of matrices' inverse: (M * V^-1). */
function multiplyByInverse(m: number[][], v: number[][]): number[][] {
    const inverse = invert(v);
    return m.map((row) =>
        inverse[0]?.map((_unused, r) => row.reduce((sum, value, t) => sum + value * (inverse[t]?.[r] ?? 0), 0)) ?? [],
    );
}

/** Reconstruct the tensor from factors and weights. */
function reconstruct(A: number[][], B: number[][], C: number[][], lambda: number[]): Tensor {
    const out: Tensor = [];
    for (let i = 0; i < A.length; i += 1) {
        const plane: number[][] = [];
        for (let j = 0; j < B.length; j += 1) {
            const row: number[] = [];
            for (let k = 0; k < C.length; k += 1) {
                let sum = 0;
                for (let r = 0; r < lambda.length; r += 1) {
                    sum += (lambda[r] ?? 0) * (A[i]?.[r] ?? 0) * (B[j]?.[r] ?? 0) * (C[k]?.[r] ?? 0);
                }
                row.push(sum);
            }
            plane.push(row);
        }
        out.push(plane);
    }
    return out;
}

/** Squared error between a tensor and its reconstruction. */
function squaredError(tensor: Tensor, approximation: Tensor): number {
    let error = 0;
    for (let i = 0; i < tensor.length; i += 1) {
        for (let j = 0; j < (tensor[i]?.length ?? 0); j += 1) {
            for (let k = 0; k < (tensor[i]?.[j]?.length ?? 0); k += 1) {
                const diff = (tensor[i]?.[j]?.[k] ?? 0) - (approximation[i]?.[j]?.[k] ?? 0);
                error += diff * diff;
            }
        }
    }
    return error;
}

/** Draw the three factor matrices as one matrix of cells. */
function makeEntities(A: number[][], B: number[][], C: number[][], active: string): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const push = (name: string, matrix: number[][], offset: number): void => {
        for (let row = 0; row < matrix.length; row += 1) {
            for (let col = 0; col < (matrix[row]?.length ?? 0); col += 1) {
                const value = matrix[row]?.[col] ?? 0;
                let state: EntityState = "idle";
                if (active === name) {
                    state = "comparing";
                } else if (active === "done") {
                    state = "sorted";
                } else if (name === "A" && active === "B") {
                    state = "sorted";
                } else if ((name === "A" || name === "B") && active === "C") {
                    state = "sorted";
                } else if (name === "A" && active === "lambda") {
                    state = "sorted";
                } else if ((name === "A" || name === "B" || name === "C") && active === "error") {
                    state = "sorted";
                }
                entities.push({
                    id: `${name}-${row}-${col}`,
                    type: "cell",
                    label: value.toFixed(2),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { matrix: name, row, col: offset + col, factorCol: col },
                });
            }
        }
    };
    push("A", A, 0);
    push("B", B, 2);
    push("C", C, 4);
    return entities;
}

/** The CP decomposition generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { tensor?: Tensor; rank?: number; sweeps?: number; seed?: number; tolerance?: number } | null
    ) ?? {};
    const rank = Math.max(1, Math.min(3, Math.floor(Number(task.rank ?? 2)) || 2));
    const sweeps = Math.max(1, Math.min(30, Math.floor(Number(task.sweeps ?? 6)) || 6));
    const seed = Math.floor(Number(task.seed ?? 5)) || 5;
    const tolerance = Math.max(0, Number(task.tolerance ?? 1e-6) || 1e-6);
    const rng = makeRng(seed);

    let tensor: Tensor;
    if (Array.isArray(task.tensor) && task.tensor.length > 0) {
        tensor = task.tensor.map((plane) =>
            (plane ?? []).map((row) => (row ?? []).map((value) => Number(value) || 0)),
        );
    } else {
        // A rank-2 ground truth so the factorization has something real to find.
        const a1 = [1, 2, 3];
        const b1 = [1, 0, 2];
        const c1 = [1, 1];
        const a2 = [0, 1, 1];
        const b2 = [2, 1, 0];
        const c2 = [1, -1];
        tensor = a1.map((a, i) =>
            b1.map((b, j) => c1.map((c, k) => a * b * c + a2[i]! * b2[j]! * c2[k]!)),
        );
    }
    const I = tensor.length;
    const J = tensor[0]?.length ?? 0;
    const K = tensor[0]?.[0]?.length ?? 0;

    const A: number[][] = Array.from({ length: I }, () => Array.from({ length: rank }, () => rng()));
    const B: number[][] = Array.from({ length: J }, () => Array.from({ length: rank }, () => rng()));
    const C: number[][] = Array.from({ length: K }, () => Array.from({ length: rank }, () => rng()));
    let lambda: number[] = new Array<number>(rank).fill(1);

    let step = 0;
    let error = squaredError(tensor, reconstruct(A, B, C, lambda));
    const frame = (
        description: string,
        line: number,
        active: string,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeEntities(A, B, C, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "matrix",
        meta: {
            A: A.map((row) => row.slice()),
            B: B.map((row) => row.slice()),
            C: C.map((row) => row.slice()),
            lambda: lambda.slice(),
            error,
            rank,
            shape: [I, J, K],
            ...extra,
        },
    });

    yield frame(`Initialized ${rank} rank-one components from seed ${seed} on a ${I}x${J}x${K} tensor.`, 0, "init");
    step += 1;

    for (let sweep = 0; sweep < sweeps; sweep += 1) {
        // Mode-1 least squares for A.
        {
            const KR: number[][] = [];
            for (let j = 0; j < J; j += 1) {
                for (let k = 0; k < K; k += 1) {
                    KR.push(Array.from({ length: rank }, (_unused, r) => (C[k]?.[r] ?? 0) * (B[j]?.[r] ?? 0)));
                }
            }
            const rhs: number[][] = Array.from({ length: I }, (_unused, i) =>
                Array.from({ length: rank }, (_unused2, r) => {
                    let sum = 0;
                    for (let t = 0; t < J * K; t += 1) {
                        sum += (tensor[i]?.[Math.floor(t / K)]?.[t % K] ?? 0) * (KR[t]?.[r] ?? 0);
                    }
                    return sum;
                }),
            );
            const updated = multiplyByInverse(rhs, hadamard(gram(C), gram(B)));
            for (let i = 0; i < I; i += 1) {
                A[i] = updated[i] ?? A[i] ?? [];
            }
        }
        yield frame(`Sweep ${sweep + 1}: solved the mode-1 least-squares problem for A.`, 1, "A");
        step += 1;

        // Mode-2 least squares for B.
        {
            const KR: number[][] = [];
            for (let i = 0; i < I; i += 1) {
                for (let k = 0; k < K; k += 1) {
                    KR.push(Array.from({ length: rank }, (_unused, r) => (C[k]?.[r] ?? 0) * (A[i]?.[r] ?? 0)));
                }
            }
            const rhs: number[][] = Array.from({ length: J }, (_unused, j) =>
                Array.from({ length: rank }, (_unused2, r) => {
                    let sum = 0;
                    for (let t = 0; t < I * K; t += 1) {
                        sum += (tensor[Math.floor(t / K)]?.[j]?.[t % K] ?? 0) * (KR[t]?.[r] ?? 0);
                    }
                    return sum;
                }),
            );
            const updated = multiplyByInverse(rhs, hadamard(gram(C), gram(A)));
            for (let j = 0; j < J; j += 1) {
                B[j] = updated[j] ?? B[j] ?? [];
            }
        }
        yield frame(`Sweep ${sweep + 1}: solved the mode-2 least-squares problem for B.`, 2, "B");
        step += 1;

        // Mode-3 least squares for C.
        {
            const KR: number[][] = [];
            for (let i = 0; i < I; i += 1) {
                for (let j = 0; j < J; j += 1) {
                    KR.push(Array.from({ length: rank }, (_unused, r) => (B[j]?.[r] ?? 0) * (A[i]?.[r] ?? 0)));
                }
            }
            const rhs: number[][] = Array.from({ length: K }, (_unused, k) =>
                Array.from({ length: rank }, (_unused2, r) => {
                    let sum = 0;
                    for (let t = 0; t < I * J; t += 1) {
                        sum += (tensor[Math.floor(t / J)]?.[t % J]?.[k] ?? 0) * (KR[t]?.[r] ?? 0);
                    }
                    return sum;
                }),
            );
            const updated = multiplyByInverse(rhs, hadamard(gram(B), gram(A)));
            for (let k = 0; k < K; k += 1) {
                C[k] = updated[k] ?? C[k] ?? [];
            }
        }
        yield frame(`Sweep ${sweep + 1}: solved the mode-3 least-squares problem for C.`, 3, "C");
        step += 1;

        // Normalize each component and move its scale into lambda.
        lambda = Array.from({ length: rank }, (_unused, r) => {
            const na = Math.hypot(...A.map((row) => row[r] ?? 0));
            const nb = Math.hypot(...B.map((row) => row[r] ?? 0));
            const nc = Math.hypot(...C.map((row) => row[r] ?? 0));
            const weight = na * nb * nc;
            for (const row of A) row[r] = (row[r] ?? 0) / (na || 1);
            for (const row of B) row[r] = (row[r] ?? 0) / (nb || 1);
            for (const row of C) row[r] = (row[r] ?? 0) / (nc || 1);
            return weight;
        });
        yield frame(`Rescaled the components; weights ${lambda.map((value) => value.toFixed(3)).join(", ")}.`, 4, "lambda");
        step += 1;

        const previous = error;
        error = squaredError(tensor, reconstruct(A, B, C, lambda));
        yield frame(`Reconstruction error ${error.toFixed(6)} (was ${previous.toFixed(6)}).`, 5, "error");
        step += 1;

        const improved = previous - error > tolerance;
        yield frame(
            improved
                ? `Error dropped by ${(previous - error).toFixed(6)}; continue the sweeps.`
                : `Error change ${(previous - error).toFixed(6)} is within tolerance; stop early.`,
            6,
            "error",
            { converged: !improved },
        );
        step += 1;
        if (!improved) {
            break;
        }
    }

    yield frame(
        `Done: ${rank} components explain the tensor with squared error ${error.toFixed(6)}.`,
        7,
        "done",
        { done: true },
    );
}

/** The CP decomposition module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of each rank-one component as a triplet of profiles, one per mode, whose outer product is a single structured pattern. Summing a few such patterns approximates the whole tensor with far fewer numbers than the dense array. Because fixing two factor matrices makes the third a plain least-squares problem, the factors can be improved one mode at a time.",
        invariants: [
            "Every ALS update minimizes the squared error with the other two factors held fixed.",
            "Rescaling a component's three vectors leaves its outer product unchanged once the scale moves into lambda.",
            "The reconstruction error never increases across a converged ALS sweep.",
        ],
        correctness:
            "For fixed B and C the mode-1 residual is linear in A, and the normal equations give A = X1 (C kron B) ((C^T C) * (B^T B))^{-1}. Each update therefore solves its subproblem exactly, and the error is nonincreasing across updates because the previous factors remain feasible. The sequence is bounded below by zero, so it converges to a stationary point; CP solutions are unique only up to component permutation and scaling, which the lambda weights absorb.",
        complexityRationale:
            "Building each Khatri-Rao product costs O(I J K R) across the three modes, the Gram matrices cost O(R^2 (I + J + K)), and each R-by-R inverse is O(R^3). Memory holds the tensor plus the three factors.",
        uses: [
            "Chemometrics and multiway data analysis",
            "Compressing neural network weights and embeddings",
            "Latent structure discovery in recommender systems",
        ],
        references: [
            "Carroll and Chang, Analysis of Individual Differences in Multidimensional Scaling, Psychometrika 1970",
            "Harshman, Foundations of the PARAFAC Procedure, UCLA Working Papers in Phonetics 1970",
            "Kolda and Bader, Tensor Decompositions and Applications, SIAM Review 2009",
        ],
        workedExample:
            "A 3x3x2 tensor built from two outer products has exact CP rank two. Asking for three components starts from random factors, and the first sweep fits A to the mode-1 unfolding, then B, then C, dropping the error sharply. Within a handful of sweeps the reconstruction matches the tensor to many digits while the extra component's weight shrinks.",
    },
    id: "canonical-polyadic-decomposition",
    name: "Canonical Polyadic Decomposition (PARAFAC)",
    category: "ml-ai",
    complexity: { time: "O(sweeps * R^2 * (I+J+K) + sweeps * I*J*K*R)", space: "O(I*J*K + R*(I+J+K))" },
    defaultInput: { rank: 3, sweeps: 8, seed: 5, tolerance: 1e-6 },
    visualType: "matrix",
    run,
    pseudocode: [
        "initialize factor matrices A, B, and C with a fixed seed",
        "update A by least squares against B and C",
        "update B by least squares against A and C",
        "update C by least squares against A and B",
        "rescale each rank-one component and record its weight",
        "measure the reconstruction error",
        "if the error still improved, repeat the updates",
        "done: report the factors, weights, and error",
    ],
};

export default module;
