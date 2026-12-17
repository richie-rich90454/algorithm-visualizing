/**
 * concurrence.ts - Two-Qubit Concurrence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Concurrence measures how entangled a two-qubit state is. For a pure state it
 * is the overlap between the state and its spin-flipped copy, which is zero
 * for a product state and one for a Bell state. For a mixed density matrix rho
 * the recipe applies the spin flip Y rho Y, forms the Hermitian product
 * sqrt(rho) (Y rho Y) sqrt(rho), takes the square roots of its eigenvalues in
 * descending order, and subtracts the last three from the first, clamped at
 * zero. The square roots are computed with Jacobi rotations, a stable method
 * for small symmetric matrices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^4 * sweeps) for the fixed four-dimensional matrices
 *   Space: O(2^4) for the matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is the 4 by 4 matrix at the current stage.
 *   - The rotation pivot pair is CYAN; the final diagonal is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The spin-flip matrix Y = sigma-y tensor sigma-y. */
export const SPIN_FLIP: number[][] = [
    [0, 0, 0, -1],
    [0, 0, 1, 0],
    [0, 1, 0, 0],
    [-1, 0, 0, 0],
];

/** One Jacobi rotation applied during diagonalization. */
export interface Rotation {
    p: number;
    q: number;
    angle: number;
}

/** Eigenvalues and eigenvectors of a symmetric matrix by Jacobi rotations. */
export function jacobiEigen(
    input: number[][],
    maxSweeps = 40,
): { values: number[]; vectors: number[][]; rotations: Rotation[] } {
    const n = input.length;
    const a = input.map((row) => row.map((value) => value));
    const v: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    const rotations: Rotation[] = [];
    for (let sweep = 0; sweep < maxSweeps; sweep += 1) {
        let off = 0;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) off += (a[p]?.[q] ?? 0) ** 2;
        }
        if (off < 1e-20) break;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = a[p]?.[q] ?? 0;
                if (Math.abs(apq) < 1e-15) continue;
                const theta = ((a[q]?.[q] ?? 0) - (a[p]?.[p] ?? 0)) / (2 * apq);
                const sign = theta >= 0 ? 1 : -1;
                const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;
                const app = a[p]?.[p] ?? 0;
                const aqq = a[q]?.[q] ?? 0;
                a[p]![p] = c * c * app - 2 * s * c * apq + s * s * aqq;
                a[q]![q] = s * s * app + 2 * s * c * apq + c * c * aqq;
                a[p]![q] = 0;
                a[q]![p] = 0;
                for (let k = 0; k < n; k += 1) {
                    if (k === p || k === q) continue;
                    const akp = a[k]?.[p] ?? 0;
                    const akq = a[k]?.[q] ?? 0;
                    a[k]![p] = c * akp - s * akq;
                    a[p]![k] = a[k]![p];
                    a[k]![q] = s * akp + c * akq;
                    a[q]![k] = a[k]![q];
                }
                for (let k = 0; k < n; k += 1) {
                    const vkp = v[k]?.[p] ?? 0;
                    const vkq = v[k]?.[q] ?? 0;
                    v[k]![p] = c * vkp - s * vkq;
                    v[k]![q] = s * vkp + c * vkq;
                }
                rotations.push({ p, q, angle: Math.atan2(s, c) });
            }
        }
    }
    return { values: a.map((row, i) => row[i] ?? 0), vectors: v, rotations };
}

/** Matrix product of two 4 by 4 matrices. */
export function matMul(left: number[][], right: number[][]): number[][] {
    const n = left.length;
    const m = right[0]?.length ?? 0;
    const inner = right.length;
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: m }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < inner; k += 1) sum += (left[i]?.[k] ?? 0) * (right[k]?.[j] ?? 0);
            return sum;
        }),
    );
}

/** Symmetric square root of a positive semidefinite matrix. */
export function sqrtSymmetric(matrix: number[][]): number[][] {
    const { values, vectors } = jacobiEigen(matrix);
    const root = vectors.map((row) => row.map(() => 0));
    for (let i = 0; i < values.length; i += 1) {
        const scale = Math.sqrt(Math.max(0, values[i] ?? 0));
        for (let r = 0; r < root.length; r += 1) {
            for (let c = 0; c < (root[r]?.length ?? 0); c += 1) {
                root[r]![c] =
                    (root[r]![c] ?? 0) + scale * (vectors[r]?.[i] ?? 0) * (vectors[c]?.[i] ?? 0);
            }
        }
    }
    return root;
}

/** The concurrence result with the intermediate matrices. */
export interface ConcurrenceResult {
    rho: number[][];
    rhoTilde: number[][];
    rootRho: number[][];
    product: number[][];
    eigenvalues: number[];
    roots: number[];
    concurrence: number;
}

/** Compute concurrence from a real density matrix. */
export function concurrenceOf(rho: number[][]): ConcurrenceResult {
    const rhoTilde = matMul(matMul(SPIN_FLIP, rho), SPIN_FLIP);
    const rootRho = sqrtSymmetric(rho);
    const product = matMul(matMul(rootRho, rhoTilde), rootRho);
    const eigenvalues = jacobiEigen(product).values;
    const roots = eigenvalues.map((value) => Math.sqrt(Math.max(0, value))).sort((x, y) => y - x);
    const raw = (roots[0] ?? 0) - (roots[1] ?? 0) - (roots[2] ?? 0) - (roots[3] ?? 0);
    return { rho, rhoTilde, rootRho, product, eigenvalues, roots, concurrence: Math.max(0, raw) };
}

/** Form a pure-state density matrix from a real amplitude vector. */
export function densityFrom(amplitudes: number[]): number[][] {
    const norm = Math.sqrt(amplitudes.reduce((sum, value) => sum + value * value, 0)) || 1;
    const state = amplitudes.map((value) => value / norm);
    return state.map((a) => state.map((b) => a * b));
}

/** The 4 by 4 cells of one matrix. */
function makeCells(
    matrix: number[][],
    pivot: { p: number; q: number } | null,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 4; col += 1) {
            const value = matrix[row]?.[col] ?? 0;
            const isPivot =
                pivot !== null &&
                ((row === pivot.p && col === pivot.q) || (row === pivot.q && col === pivot.p));
            const state: EntityState = done
                ? row === col
                    ? "sorted"
                    : "idle"
                : isPivot
                  ? "comparing"
                  : row === col
                    ? "active"
                    : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: value.toFixed(3),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, diagonal: row === col },
            });
        }
    }
    return entities;
}

/** The concurrence generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { amplitudes?: number[]; rho?: number[][] } | null) ?? {};
    const amplitudes =
        Array.isArray(task.amplitudes) && task.amplitudes.length === 4
            ? task.amplitudes
            : [0.8, 0, 0, 0.6];
    const rho =
        Array.isArray(task.rho) && task.rho.length === 4
            ? task.rho.map((row) => [0, 1, 2, 3].map((col) => row[col] ?? 0))
            : densityFrom(amplitudes);
    const result = concurrenceOf(rho);
    let step = 0;

    const meta = (stage: string, done: boolean) => ({
        stage,
        concurrence: result.concurrence,
        roots: [...result.roots],
        eigenvalues: result.eigenvalues.map((value) => Math.max(0, value)),
        trace: rho.reduce((sum, row, i) => sum + (row[i] ?? 0), 0),
        pure: Math.abs(rho.reduce((sum, row, i) => sum + (row[i] ?? 0), 0) - 1) < 1e-9,
        done,
    });

    yield {
        stepNumber: step++,
        entities: makeCells(rho, null, false),
        edges: [],
        description: `Two-qubit state normalized to trace ${rho.reduce((sum, row, i) => sum + (row[i] ?? 0), 0).toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("init", false),
    };
    yield {
        stepNumber: step++,
        entities: makeCells(result.rho, null, false),
        edges: [],
        description: `Density matrix rho with ${result.rho.length} by ${result.rho.length} real entries.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta("rho", false),
    };
    yield {
        stepNumber: step++,
        entities: makeCells(result.rhoTilde, null, false),
        edges: [],
        description: `Spin-flipped copy Y rho Y for Y = sigma-y tensor sigma-y.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: meta("spin-flip", false),
    };
    yield {
        stepNumber: step++,
        entities: makeCells(result.rootRho, null, false),
        edges: [],
        description: `Symmetric square root A of rho from its eigendecomposition.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: meta("sqrt", false),
    };
    yield {
        stepNumber: step++,
        entities: makeCells(result.product, null, false),
        edges: [],
        description: `B = A rho-tilde A is symmetric with nonnegative eigenvalues.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta("product", false),
    };

    const diagonalization = jacobiEigen(result.product);
    const shown = diagonalization.rotations.slice(0, 8);
    for (const rotation of shown) {
        yield {
            stepNumber: step++,
            entities: makeCells(result.product, { p: rotation.p, q: rotation.q }, false),
            edges: [],
            description: `Jacobi rotation zeroing entry (${rotation.p}, ${rotation.q}) by angle ${rotation.angle.toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta("rotate", false),
        };
    }
    const diagonal = result.product.map((row, i) =>
        row.map((_value, j) => (i === j ? Math.max(0, diagonalization.values[i] ?? 0) : 0)),
    );
    yield {
        stepNumber: step++,
        entities: makeCells(diagonal, null, false),
        edges: [],
        description: `B is diagonal after ${diagonalization.rotations.length} rotation(s); the diagonal holds its eigenvalues.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta("diagonal", false),
    };
    yield {
        stepNumber: step++,
        entities: makeCells(diagonal, null, false),
        edges: [],
        description: `Sorted square roots: ${result.roots.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta("roots", false),
    };
    yield {
        stepNumber: step,
        entities: makeCells(diagonal, null, true),
        edges: [],
        description: `Concurrence ${result.concurrence.toFixed(4)}: ${result.concurrence.toFixed(4) === "0.0000" ? "separable" : result.concurrence > 0.999 ? "maximally entangled" : "partially entangled"}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta("done", true),
    };
}

/** The concurrence module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Entanglement means a two-qubit state cannot be written as a product of independent qubit states. Concurrence makes that concrete by comparing the state with its spin-flipped copy: a product state is orthogonal to its flip, while a Bell state is parallel to it. For mixed states the same idea is applied through the square root of the density matrix, which keeps the measure faithful under classical noise.",
        invariants: [
            "Concurrence lies between zero and one for valid two-qubit states.",
            "It is zero exactly for separable pure states and one for Bell states.",
            "It is invariant under local unitary operations.",
            "The four roots are nonnegative and their squares sum to at most one.",
        ],
        correctness:
            "For a pure state the spin-flipped overlap equals twice the product of the Schmidt coefficients, which is zero exactly when the state factors. For a mixed state the operator B = sqrt(rho) rho-tilde sqrt(rho) is similar to rho rho-tilde, so its eigenvalues are the same nonnegative values and their square roots are the lambda values in the standard definition. Sorting them and subtracting the last three from the largest is the Wootters formula, and clamping at zero handles states where the sum of the smaller roots exceeds the largest, which are exactly the separable ones.",
        complexityRationale:
            "The matrices are fixed at four by four, and each Jacobi sweep tests six off-diagonal entries and applies a constant amount of arithmetic per rotation, so the cost is O(1) in the input size with a small constant depending on the number of sweeps. Space is a handful of four by four matrices.",
        uses: [
            "Quantifying entanglement in quantum information experiments",
            "Witnessing entanglement in two-qubit state tomography",
            "Benchmarking entanglement generation in photonic and superconducting devices",
        ],
        references: [
            "Wootters, Entanglement of Formation of an Arbitrary Two-Qubit State, 1998",
            "Hill and Wootters, Entanglement of a Pair of Quantum Bits, 1997",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, chapter 12",
        ],
        workedExample:
            "The state (0.8, 0, 0, 0.6) is already normalized. Its density matrix is the outer product of the vector with itself, and the spin flip swaps and signs the outer entries. The product B has roots 0.96 and 0, so the concurrence is 0.96, close to the Bell value of one. The Bell state (0.7071, 0, 0, 0.7071) instead gives roots 1, 0, 0, 0 and concurrence exactly one.",
    },
    id: "concurrence",
    name: "Two-Qubit Concurrence",
    category: "quantum",
    complexity: { time: "O(1) for fixed 4 by 4 matrices", space: "O(1)" },
    defaultInput: { amplitudes: [0.8, 0, 0, 0.6] },
    visualType: "grid",
    run,
    pseudocode: [
        "normalize the state vector or sanitize the density matrix",
        "form rho as the outer product for a pure state",
        "compute rho-tilde = Y rho Y with Y = sigma-y tensor sigma-y",
        "take the symmetric square root A of rho",
        "form B = A rho-tilde A, which is symmetric",
        "run Jacobi rotations until B is diagonal",
        "sort the square roots of the diagonal entries in descending order",
        "done: concurrence = max(0, root1 - root2 - root3 - root4)",
    ],
};

export default module;
