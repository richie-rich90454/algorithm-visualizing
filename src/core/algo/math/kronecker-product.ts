/**
 * kronecker-product.ts – The Kronecker (tensor) product of two matrices.
 *
 * For A of size m x n and B of size p x q, A ⊗ B is the (m p) x (n q) block
 * matrix whose (i, j) block is a[i][j] * B. It is the matrix of the tensor
 * product of two linear maps and underlies quantum state vectors, Sylvester
 * equations, and fast transforms.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_A = [
    [1, 2],
    [3, 4],
];
const DEFAULT_B = [
    [0, 5],
    [6, 7],
];

function cell(row: number, col: number, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label: Number.isInteger(value) ? `${value}` : value.toFixed(2),
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/** Coerce an unknown input into a small rectangular numeric matrix. */
function matrix(value: unknown, fallback: number[][]): number[][] {
    if (!Array.isArray(value) || value.length === 0) return fallback.map((row) => [...row]);
    const rows: number[][] = value.slice(0, 4).map((row) =>
        Array.isArray(row)
            ? row.slice(0, 4).map((entry) => (typeof entry === "number" && Number.isFinite(entry) ? entry : 0))
            : [],
    );
    const width = Math.max(...rows.map((row) => row.length));
    if (width === 0) return fallback.map((row) => [...row]);
    return rows.map((row) => Array.from({ length: width }, (_, j) => row[j] ?? 0));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: unknown; b?: unknown } | null) ?? {};
    const a = matrix(task.a, DEFAULT_A);
    const b = matrix(task.b, DEFAULT_B);
    const m = a.length;
    const n = (a[0] as number[]).length;
    const p = b.length;
    const q = (b[0] as number[]).length;

    const result: number[][] = Array.from({ length: m * p }, () => Array.from({ length: n * q }, () => 0));
    const filled: boolean[][] = Array.from({ length: m * p }, () => Array.from({ length: n * q }, () => false));

    let step = 0;
    const frame = (
        description: string,
        codeLineNumber: number,
        active: { row: number; col: number } | null = null,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: result.flatMap((row, r) =>
            row.map((value, c) => {
                const inBlock =
                    active !== null && r >= active.row * p && r < (active.row + 1) * p && c >= active.col * q && c < (active.col + 1) * q;
                return cell(r, c, value, inBlock ? "comparing" : filled[r]?.[c] ? "sorted" : "idle");
            }),
        ),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { a, b, result: result.map((row) => [...row]), rows: m * p, cols: n * q, ...meta },
    });

    yield frame(`A is ${m} x ${n} and B is ${p} x ${q}.`, 0, null, { m, n, p, q });
    step += 1;
    yield frame(`Allocate a ${m * p} x ${n * q} result matrix.`, 1);
    step += 1;

    for (let i = 0; i < m; i += 1) {
        for (let j = 0; j < n; j += 1) {
            const scale = (a[i] as number[])[j] as number;
            yield frame(`Block (${i}, ${j}) uses a[${i}][${j}] = ${scale}.`, 2, { row: i, col: j }, {
                block: { row: i, col: j },
                scale,
            });
            step += 1;

            const scaled = b.map((row) => row.map((value) => value * scale));
            yield frame(`Scale B by ${scale} to form the block.`, 3, { row: i, col: j }, { block: scaled });
            step += 1;

            for (let r = 0; r < p; r += 1) {
                for (let c = 0; c < q; c += 1) {
                    const targetRow = i * p + r;
                    const targetCol = j * q + c;
                    (result[targetRow] as number[])[targetCol] = (scaled[r] as number[])[c] as number;
                    (filled[targetRow] as boolean[])[targetCol] = true;
                }
            }
            yield frame(`Place the block at rows ${i * p} to ${i * p + p - 1} and columns ${j * q} to ${j * q + q - 1}.`, 4, {
                row: i,
                col: j,
            });
            step += 1;
            yield frame(`Block (${i}, ${j}) is done; move to the next block.`, 5, { row: i, col: j }, {
                placed: i * n + j + 1,
            });
            step += 1;
        }
    }

    yield frame(`Done: the ${m * p} x ${n * q} Kronecker product is complete.`, 6, null, {
        result: result.map((row) => [...row]),
    });
}

const module: AlgorithmModule = {
    id: "kronecker-product",
    name: "Kronecker Product",
    category: "math",
    complexity: { time: "O(m n p q)", space: "O(m n p q)" },
    defaultInput: { a: DEFAULT_A, b: DEFAULT_B },
    visualType: "grid",
    run,
    pseudocode: [
        "read the shapes m x n of A and p x q of B",
        "allocate a result with m p rows and n q columns",
        "for each entry a[i][j] of A",
        "scale B by a[i][j] to form one block",
        "place that block at rows i p and columns j q",
        "repeat for every block of A",
        "done: return the m p by n q block matrix",
    ],
    education: {
        intuition:
            "The Kronecker product turns two small matrices into one big block matrix: each entry of A becomes a copy of B multiplied by that entry. It is exactly how the tensor product of two linear maps looks in a basis, which is why it appears whenever a system is built from independent pieces.",
        invariants: [
            "The block at position (i, j) is the matrix a[i][j] times B.",
            "The result has m p rows and n q columns when A is m x n and B is p x q.",
            "Vectorization turns (A ⊗ B) vec(X) into vec(B X A^T).",
        ],
        correctness:
            "Each pair (i, j) is visited once and writes its scaled copy of B into a disjoint block of the result, so every output entry is written exactly once with the value a[i][j] b[r][c]. That is the definition of the Kronecker product entrywise. The block ranges are disjoint because consecutive blocks advance by p rows or q columns, which also proves the final dimensions.",
        complexityRationale:
            "The result has m n p q entries and each is written once, so time is proportional to that count. The result itself needs the same number of cells, so space is O(m n p q).",
        uses: [
            "Building Hamiltonians for composite quantum systems",
            "Writing the Sylvester equation as one large linear system",
            "Fast transforms and image processing on separable kernels",
        ],
        references: [
            "Horn and Johnson, Topics in Matrix Analysis, Cambridge University Press, 1991",
            "Van Loan, The Kronecker Product in Numerical Linear Algebra, 2000",
            "Bellman, Introduction to Matrix Analysis, SIAM Classics, 1997",
        ],
        workedExample:
            "With A = [[1, 2], [3, 4]] and B = [[0, 5], [6, 7]], the first block is 1 * B = [[0, 5], [6, 7]] and the second is 2 * B = [[0, 10], [12, 14]]. Stacking the four blocks gives a 4 x 4 matrix whose top row is 0, 5, 0, 10.",
    },
};

export default module;
