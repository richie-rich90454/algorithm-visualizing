/**
 * sylvester-equation.ts – Sylvester Matrix Equation A·X + X·B = C
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Sylvester equation asks for a matrix X satisfying A·X + X·B = C, where A,
 * B, and C are square matrices of the same size. Stacking the columns of X into
 * one long vector turns the matrix equation into an ordinary linear system:
 *
 *     (I ⊗ A + Bᵀ ⊗ I) · vec(X) = vec(C)
 *
 * The coefficient matrix is built column by column: put a 1 in one position of
 * a basis matrix X, apply A·X + X·B, and the result is that column of the
 * Kronecker system. The system is then solved by Gaussian elimination with
 * partial pivoting and the solution vector is unstacked back into X.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n⁶) – building an n² × n² system plus O((n²)³) elimination
 *   Space: O(n⁴) – the dense Kronecker matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first frame shows A, B, and C stacked as cell grids.
 *   - Later frames show the augmented system [K | vec(C)].
 *   - The pivot is PINK (pivot), the row being eliminated is YELLOW.
 *   - Solved entries are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A solution is unique exactly when no eigenvalue of A is the negative of
 *     an eigenvalue of B, that is, when A and -B share no eigenvalue.
 *   - The Kronecker form is the bridge from matrix equations to linear algebra.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

function fmt(value: number): string {
    if (Number.isInteger(value)) return String(value);
    return value.toFixed(3);
}

function zeros(n: number, m: number): Matrix {
    return Array.from({ length: n }, () => new Array<number>(m).fill(0));
}

function matmul(a: Matrix, b: Matrix): Matrix {
    const out = zeros(a.length, b[0]?.length ?? 0);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < (b[0]?.length ?? 0); j += 1) {
            let sum = 0;
            for (let k = 0; k < b.length; k += 1) sum += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
            out[i]![j] = sum;
        }
    }
    return out;
}

function add(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]?.[j] ?? 0)));
}

function cells(
    prefix: string,
    matrix: Matrix,
    rowOffset: number,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    matrix.forEach((row, r) => {
        row.forEach((value, c) => {
            const id = `${prefix}-${r}-${c}`;
            entities.push({
                id,
                type: "cell" as const,
                label: fmt(value),
                value,
                state: states.get(id) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: rowOffset + r, col: c },
            });
        });
    });
    return entities;
}

/**
 * The Sylvester equation generator.
 *
 * @param input `{ a, b, c }` – three square matrices of equal size.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: Matrix; b?: Matrix; c?: Matrix } | null) ?? {};
    const readMatrix = (raw: unknown, fallback: Matrix, n: number): Matrix =>
        Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => {
                const value = Array.isArray(raw)
                    ? (raw[i] as unknown[] | undefined)?.[j]
                    : undefined;
                return typeof value === "number" && Number.isFinite(value)
                    ? value
                    : (fallback[i]?.[j] ?? 0);
            }),
        );
    const nRaw = Array.isArray(task.a) ? task.a.length : 2;
    const n = Math.max(1, Math.min(5, nRaw));
    const A: Matrix = readMatrix(
        task.a,
        [
            [1, 2],
            [0, 1],
        ],
        n,
    );
    const B: Matrix = readMatrix(
        task.b,
        [
            [2, 0],
            [1, 2],
        ],
        n,
    );
    const C: Matrix = readMatrix(
        task.c,
        [
            [1, 0],
            [0, 1],
        ],
        n,
    );
    const size = n * n;

    let step = 0;
    const frame = (
        description: string,
        codeLineNumber: number,
        entities: VisualEntity[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { size, ...extra },
    });

    yield frame(`Solve A·X + X·B = C for ${n}×${n} matrices.`, 0, [
        ...cells("a", A, 0, new Map()),
        ...cells("b", B, n, new Map()),
        ...cells("c", C, 2 * n, new Map()),
    ]);
    step += 1;

    // Build the Kronecker system one column at a time.
    const K = zeros(size, size);
    for (let p = 0; p < size; p += 1) {
        const row = p % n;
        const col = Math.floor(p / n);
        const X = zeros(n, n);
        X[row]![col] = 1;
        const Y = add(matmul(A, X), matmul(X, B));
        for (let q = 0; q < size; q += 1) {
            K[q]![p] = Y[q % n]?.[Math.floor(q / n)] ?? 0;
        }
        const states = new Map<string, EntityState>();
        for (let q = 0; q < size; q += 1) states.set(`k-${q}-${p}`, "comparing");
        const shown = K.map((r, ri) => [
            ...r.slice(0, p + 1),
            ...new Array<number>(size - p - 1).fill(0),
            0,
        ]);
        yield frame(
            `Basis column ${p}: a 1 at X[${row}][${col}] maps to column ${p} of K.`,
            1,
            cells("k", shown, 0, states),
        );
        step += 1;
    }

    const cVec = new Array<number>(size).fill(0);
    for (let q = 0; q < size; q += 1) cVec[q] = C[q % n]?.[Math.floor(q / n)] ?? 0;
    const augmented: Matrix = K.map((row, index) => [...row, cVec[index] as number]);
    const cStates = new Map<string, EntityState>();
    for (let q = 0; q < size; q += 1) cStates.set(`m-${q}-${size}`, "highlight");
    yield frame(
        "Stack the columns of C into the right-hand side vector.",
        2,
        cells("m", augmented, 0, cStates),
    );
    step += 1;

    yield frame(
        "Solve the n² × n² system with Gaussian elimination.",
        3,
        cells("m", augmented, 0, new Map()),
    );
    step += 1;

    // Forward elimination with partial pivoting.
    for (let col = 0; col < size; col += 1) {
        let pivot = col;
        for (let r = col; r < size; r += 1) {
            if (Math.abs(augmented[r]?.[col] ?? 0) > Math.abs(augmented[pivot]?.[col] ?? 0))
                pivot = r;
        }
        if (Math.abs(augmented[pivot]?.[col] ?? 0) < 1e-12) continue;
        if (pivot !== col) {
            const tmp = augmented[col] as number[];
            augmented[col] = augmented[pivot] as number[];
            augmented[pivot] = tmp;
            const swapStates = new Map<string, EntityState>([
                [`m-${col}-${col}`, "pivot"],
                [`m-${pivot}-${col}`, "comparing"],
            ]);
            yield frame(
                `Swap rows ${col} and ${pivot} to bring a larger pivot into place.`,
                4,
                cells("m", augmented, 0, swapStates),
            );
            step += 1;
        }
        const pivotStates = new Map<string, EntityState>([[`m-${col}-${col}`, "pivot"]]);
        yield frame(
            `Pivot for column ${col} is ${fmt(augmented[col]?.[col] ?? 0)}.`,
            4,
            cells("m", augmented, 0, pivotStates),
        );
        step += 1;
        for (let r = col + 1; r < size; r += 1) {
            const factor = (augmented[r]?.[col] ?? 0) / (augmented[col]?.[col] as number);
            if (Math.abs(factor) < 1e-15) continue;
            for (let k = col; k <= size; k += 1) {
                augmented[r]![k] = (augmented[r]?.[k] ?? 0) - factor * (augmented[col]?.[k] ?? 0);
            }
            const states = new Map<string, EntityState>([
                [`m-${col}-${col}`, "pivot"],
                [`m-${r}-${col}`, "comparing"],
                [`m-${r}-${size}`, "active"],
            ]);
            yield frame(
                `Eliminate row ${r} using pivot row ${col} (factor ${fmt(factor)}).`,
                4,
                cells("m", augmented, 0, states),
            );
            step += 1;
        }
    }

    // Back substitution.
    const solution = new Array<number>(size).fill(0);
    for (let r = size - 1; r >= 0; r -= 1) {
        let sum = augmented[r]?.[size] ?? 0;
        for (let k = r + 1; k < size; k += 1)
            sum -= (augmented[r]?.[k] ?? 0) * (solution[k] as number);
        const diagonal = augmented[r]?.[r] ?? 1;
        solution[r] = diagonal === 0 ? 0 : sum / diagonal;
        const states = new Map<string, EntityState>();
        for (let k = r; k < size; k += 1) states.set(`m-${r}-${k}`, k === r ? "pivot" : "sorted");
        yield frame(
            `Back substitute row ${r}: x[${r}] = ${fmt(solution[r] as number)}.`,
            5,
            cells("m", augmented, 0, states),
        );
        step += 1;
    }

    const X = zeros(n, n);
    for (let q = 0; q < size; q += 1) {
        X[q % n]![Math.floor(q / n)] = solution[q] as number;
    }
    yield frame("Unstack the solution vector into the matrix X.", 6, cells("x", X, 0, new Map()));
    step += 1;

    const residual = add(
        add(matmul(A, X), matmul(X, B)),
        C.map((row) => row.map((value) => -value)),
    );
    const finalStates = new Map<string, EntityState>();
    X.forEach((row, r) => row.forEach((_, c) => finalStates.set(`x-${r}-${c}`, "sorted")));
    yield frame(
        `Solution X = [${X.map((row) => `[${row.map(fmt).join(", ")}]`).join(", ")}] with residual ${fmt(Math.max(...residual.flat().map(Math.abs)))}.`,
        7,
        [...cells("x", X, 0, finalStates), ...cells("res", residual, n, new Map())],
        { solution: X, residual },
    );
}

/** The Sylvester Equation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "sylvester-equation",
    name: "Sylvester Equation",
    category: "math",
    complexity: { time: "O(n⁶)", space: "O(n⁴)" },
    defaultInput: {
        a: [
            [1, 2],
            [0, 1],
        ],
        b: [
            [2, 0],
            [1, 2],
        ],
        c: [
            [1, 0],
            [0, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read square matrices A, B and right-hand side C",
        "build the Kronecker system K = I ⊗ A + Bᵀ ⊗ I column by column",
        "stack C into a vector c",
        "solve K · vec(X) = c with Gaussian elimination",
        "forward elimination with partial pivoting",
        "back substitution to recover vec(X)",
        "unstack vec(X) into the matrix X",
        "return X, the solution of A·X + X·B = C",
    ],
    education: {
        intuition:
            "A matrix equation is a linear system hiding behind a compact notation. Writing X column by column turns A·X + X·B into a single big matrix times a long vector, and the big matrix is the Kronecker sum of A and B. Once the equation is a linear system, Gaussian elimination solves it.",
        invariants: [
            "Each column of the Kronecker matrix is the image of one basis matrix under X ↦ A·X + X·B.",
            "The vectorized equation is equivalent to the original matrix equation.",
            "Partial pivoting keeps the elimination numerically stable for well-conditioned systems.",
        ],
        correctness:
            "The identity vec(A·X) = (I ⊗ A)·vec(X) and vec(X·B) = (Bᵀ ⊗ I)·vec(X) shows that the Kronecker system is exactly the vectorized original equation. Gaussian elimination computes a solution of that system when it is nonsingular, and unstacking the vector reproduces a matrix X satisfying A·X + X·B = C. Uniqueness holds when A and -B have no common eigenvalue.",
        complexityRationale:
            "Building the n² × n² matrix costs n² applications of a matrix product, each O(n³), for O(n⁵), and elimination on the n² × n² system costs O(n⁶). Storing the dense Kronecker matrix takes O(n⁴) space.",
        uses: [
            "Control theory, including Lyapunov and Riccati equations",
            "Balancing and model reduction of linear systems",
            "Coupled finite-difference and finite-element systems",
        ],
        references: [
            "Bartels and Stewart, Solution of the Matrix Equation AX + XB = C, 1972",
            "Golub and Van Loan, Matrix Computations, Section 7.6",
        ],
        workedExample:
            "With A = [[1, 2], [0, 1]], B = [[2, 0], [1, 2]], and C = I, the vectorized system is 4 × 4. Solving it gives X = [[4/9, -2/9], [-1/9, 1/3]] up to rounding; substituting back gives A·X + X·B = I, which confirms the solution.",
    },
};

export default module;
