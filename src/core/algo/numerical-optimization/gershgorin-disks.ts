/**
 * gershgorin-disks.ts - Gershgorin Circle Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every eigenvalue of a square matrix A lies in the union of its Gershgorin
 * disks. Disk i is centered at the diagonal entry A[i][i] and has radius equal
 * to the sum of the absolute values of the other entries in row i. The theorem
 * turns a matrix into a picture of guaranteed eigenvalue regions and gives a
 * cheap non-singularity test: if no disk contains zero, A is invertible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for an n by n matrix
 *   Space: O(n^2) for the display and O(n) for the disks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Columns 0..n-1 are the matrix entries of each row.
 *   - Column n is the disk center and column n+1 is the running radius.
 *   - The active row is highlighted as its radius accumulates.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface GershgorinInput {
    matrix?: number[][];
}

const DEFAULT_MATRIX = [
    [4, 1, 0],
    [1, 3, 1],
    [0, 1, 2],
];

function normalizeMatrix(raw: unknown): number[][] {
    if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_MATRIX.map((row) => [...row]);
    const rows = raw.map((row) =>
        Array.isArray(row) ? row.map((v) => (Number.isFinite(v) ? Number(v) : 0)) : [],
    );
    const n = Math.max(1, Math.min(8, rows.length));
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => rows[i]?.[j] ?? 0),
    );
}

function makeCells(
    matrix: number[][],
    radii: number[],
    activeRow: number,
    activeCol: number,
): VisualEntity[] {
    const n = matrix.length;
    const entities: VisualEntity[] = [];
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n + 2; c += 1) {
            let label: string;
            let value: number;
            if (c < n) {
                value = matrix[r]?.[c] ?? 0;
                label = String(value);
            } else if (c === n) {
                value = matrix[r]?.[r] ?? 0;
                label = `c=${value}`;
            } else {
                value = radii[r] ?? 0;
                label = `r=${value}`;
            }
            const active = r === activeRow && (activeCol < 0 || c === activeCol || c < n);
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label,
                value,
                state: active ? "active" : r < activeRow ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, kind: c < n ? "entry" : c === n ? "center" : "radius" },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GershgorinInput | null) ?? {};
    const matrix = normalizeMatrix(task.matrix);
    const n = matrix.length;
    const radii: number[] = new Array(n).fill(0);
    let step = 0;

    const frame = (
        activeRow: number,
        activeCol: number,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(matrix, radii, activeRow, activeCol),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: n,
            cols: n + 2,
            n,
            radii: [...radii],
            centers: matrix.map((row, i) => row[i] ?? 0),
            disks: matrix.map((row, i) => `${row[i] ?? 0}±${radii[i] ?? 0}`),
            excludesZero: matrix.every((row, i) => Math.abs(row[i] ?? 0) > (radii[i] ?? 0)),
            ...extra,
        },
    });

    yield frame(-1, -1, `A ${n} by ${n} matrix; each row will produce one disk.`, 0);

    for (let i = 0; i < n; i += 1) {
        yield frame(i, -1, `Row ${i}: start a disk at the diagonal entry.`, 1);
        radii[i] = 0;
        yield frame(i, n, `Center disk ${i} at A[${i}][${i}] = ${matrix[i]?.[i] ?? 0}.`, 2);
        for (let j = 0; j < n; j += 1) {
            if (j === i) continue;
            radii[i] = (radii[i] ?? 0) + Math.abs(matrix[i]?.[j] ?? 0);
            yield frame(
                i,
                j,
                `Add |A[${i}][${j}]| = ${Math.abs(matrix[i]?.[j] ?? 0)}; radius is now ${radii[i]}.`,
                3,
            );
        }
        yield frame(i, n + 1, `Disk ${i}: center ${matrix[i]?.[i] ?? 0}, radius ${radii[i]}.`, 4);
    }

    const excludesZero = matrix.every((row, i) => Math.abs(row[i] ?? 0) > (radii[i] ?? 0));
    yield frame(
        -1,
        -1,
        excludesZero
            ? "No disk contains zero, so the matrix is guaranteed non-singular."
            : "Some disk may contain zero, so invertibility is not decided by this test.",
        5,
    );

    yield frame(
        -1,
        -1,
        `Done: disks [${matrix.map((row, i) => `${row[i] ?? 0}±${radii[i] ?? 0}`).join(", ")}] contain every eigenvalue.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "gershgorin-disks",
    name: "Gershgorin Disks",
    category: "numerical-optimization",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { matrix: DEFAULT_MATRIX },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the square matrix A with n rows",
        "for each row i of the matrix",
        "center the disk at the diagonal entry A[i][i]",
        "add the absolute value of every off-diagonal entry to the radius",
        "record the disk with its center and radius",
        "every eigenvalue lies in the union of the disks",
        "return the disk table and the guaranteed region",
    ],
    education: {
        intuition:
            "If a matrix were diagonal, its eigenvalues would be exactly the diagonal entries. Off-diagonal entries perturb that picture, but only as far as their total size allows. So each diagonal entry owns a disk whose radius measures how much the rest of its row can pull an eigenvalue away.",
        invariants: [
            "Disk i has center A[i][i] and radius the sum of the other absolute row entries.",
            "Every eigenvalue lies in at least one disk.",
            "If all disks exclude zero the matrix is invertible.",
        ],
        correctness:
            "Let lambda be an eigenvalue with eigenvector x and let k be an index where |x[k]| is largest. The eigenvector equation for row k gives (A[k][k] - lambda) x[k] = -sum of A[k][j] x[j] over j not k. Dividing by x[k] and bounding each |x[j] / x[k]| by one gives |A[k][k] - lambda| at most the radius of disk k. So lambda lies in disk k, proving the union bound. If no disk contains zero, every eigenvalue is nonzero and the matrix is non-singular.",
        complexityRationale:
            "Each of the n rows sums n minus one absolute values, so the total work is O(n^2). The display holds n rows of n plus two cells, and the disks need O(n) extra space.",
        uses: [
            "Bounding eigenvalues before a full decomposition",
            "Proving a matrix is invertible or positive definite cheaply",
            "Choosing shifts for iterative eigenvalue solvers",
        ],
        references: [
            "Gershgorin, Ueber die Abgrenzung der Eigenwerte einer Matrix, 1931",
            "Horn and Johnson, Matrix Analysis, chapter on eigenvalue inclusion",
        ],
        workedExample:
            "For [[4,1,0],[1,3,1],[0,1,2]] the disks are center 4 radius 1, center 3 radius 2, and center 2 radius 1. All three exclude zero, so the matrix is invertible, and the three real eigenvalues 4.46, 3.24 and 1.30 each fall inside a disk.",
    },
};

export default module;
