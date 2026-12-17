/**
 * aca-low-rank.ts - Adaptive Cross Approximation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Adaptive cross approximation (ACA) builds a low-rank factorization of a
 * matrix using only a few of its entries. It repeatedly finds the largest
 * remaining residual entry, takes that column and scaled row as the next
 * factors, and subtracts their outer product. For a matrix of numerical rank r
 * the residual vanishes after r steps, so ACA needs r rows and r columns
 * instead of the whole matrix. It is the workhorse behind hierarchical matrix
 * compression in boundary-element and integral-equation solvers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r * rows * cols) for rank r
 *   Space: O(rows * cols) for the residual plus O(r * (rows + cols)) factors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per matrix entry, labeled with its residual value.
 *   - The pivot entry is yellow; nonzero residuals are blue and zeros gray.
 *   - Each iteration removes one rank-one layer from the residual.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build a synthetic low-rank matrix from two small integer factors. */
function buildMatrix(rows: number, cols: number, rank: number, seed: number): number[][] {
    let state = seed >>> 0;
    const rand = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
    const left = Array.from({ length: rows }, () =>
        Array.from({ length: rank }, () => Math.floor(rand() * 7) - 3),
    );
    const right = Array.from({ length: rank }, () =>
        Array.from({ length: cols }, () => Math.floor(rand() * 7) - 3),
    );
    return Array.from({ length: rows }, (_, i) =>
        Array.from({ length: cols }, (_, j) =>
            right.reduce((total, row, k) => total + left[i]![k]! * row[j]!, 0),
        ),
    );
}

/** Frobenius norm of a matrix. */
function frobenius(matrix: number[][]): number {
    let total = 0;
    for (const row of matrix) for (const value of row) total += value * value;
    return Math.sqrt(total);
}

/** Largest absolute entry and its position. */
function maxEntry(matrix: number[][]): { row: number; col: number; value: number } {
    let row = 0;
    let col = 0;
    let value = 0;
    matrix.forEach((entries, i) =>
        entries.forEach((entry, j) => {
            if (Math.abs(entry) > Math.abs(value)) {
                row = i;
                col = j;
                value = entry;
            }
        }),
    );
    return { row, col, value };
}

/** Grid cells for a residual matrix. */
function makeCells(residual: number[][], pivotRow: number, pivotCol: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    residual.forEach((entries, row) =>
        entries.forEach((value, col) => {
            let state: EntityState = "unvisited";
            if (row === pivotRow && col === pivotCol) state = "active";
            else if (Math.abs(value) > 1e-9) state = value > 0 ? "sorted" : "comparing";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value.toFixed(2),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, value },
            });
        }),
    );
    return cells;
}

/** The adaptive cross approximation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            rows?: number;
            cols?: number;
            rank?: number;
            seed?: number;
            tolerance?: number;
        } | null) ?? {};
    const rows = Math.max(2, Math.min(8, Math.floor(Number(task.rows ?? 5)) || 5));
    const cols = Math.max(2, Math.min(8, Math.floor(Number(task.cols ?? 6)) || 6));
    const rank = Math.max(
        1,
        Math.min(Math.min(rows, cols), Math.floor(Number(task.rank ?? 2)) || 2),
    );
    const seed = Number.isFinite(task.seed) ? Number(task.seed) : 7;
    const tolerance = Math.max(1e-12, Number(task.tolerance ?? 1e-9));
    const matrix = buildMatrix(rows, cols, rank, seed);
    const residual = matrix.map((row) => [...row]);
    const U: number[][] = [];
    const V: number[][] = [];
    const maxRank = Math.min(Math.min(rows, cols), rank + 1);

    let step = 0;
    const base = { rows, cols, targetRank: rank, maxRank, tolerance };

    yield {
        stepNumber: step,
        entities: makeCells(residual, -1, -1),
        edges: [],
        description: `Residual starts as the full ${rows}-by-${cols} matrix with numerical rank ${rank}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            ...base,
            phase: "init",
            residual: residual.map((row) => [...row]),
            error: frobenius(residual),
            rankUsed: 0,
            U: [],
            V: [],
        },
    };
    step += 1;

    let rankUsed = 0;
    for (let iteration = 0; iteration < maxRank; iteration += 1) {
        const pivot = maxEntry(residual);
        yield {
            stepNumber: step,
            entities: makeCells(residual, pivot.row, pivot.col),
            edges: [],
            description: `Iteration ${iteration}: largest residual entry ${pivot.value.toFixed(3)} at row ${pivot.row}, column ${pivot.col}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: {
                ...base,
                phase: "pivot",
                residual: residual.map((row) => [...row]),
                error: frobenius(residual),
                rankUsed,
                pivot: [pivot.row, pivot.col],
                pivotValue: pivot.value,
                U: U.map((column) => [...column]),
                V: V.map((row) => [...row]),
            },
        };
        step += 1;

        if (Math.abs(pivot.value) <= tolerance) {
            yield {
                stepNumber: step,
                entities: makeCells(residual, pivot.row, pivot.col),
                edges: [],
                description: `The pivot is below ${tolerance}, so the residual is numerically zero and ACA stops.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: {
                    ...base,
                    phase: "stop",
                    residual: residual.map((row) => [...row]),
                    error: frobenius(residual),
                    rankUsed,
                    U: U.map((column) => [...column]),
                    V: V.map((row) => [...row]),
                },
            };
            step += 1;
            break;
        }

        const column = residual.map((row) => row[pivot.col]!);
        const rowFactor = residual[pivot.row]!.map((value) => value / pivot.value);
        U.push(column);
        V.push(rowFactor);
        rankUsed += 1;

        yield {
            stepNumber: step,
            entities: makeCells(residual, pivot.row, pivot.col),
            edges: [],
            description: `New factors: left column ${pivot.col} and the pivot row scaled by 1/${pivot.value.toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                ...base,
                phase: "factors",
                residual: residual.map((row) => [...row]),
                error: frobenius(residual),
                rankUsed,
                pivot: [pivot.row, pivot.col],
                U: U.map((vector) => [...vector]),
                V: V.map((vector) => [...vector]),
            },
        };
        step += 1;

        for (let i = 0; i < rows; i += 1) {
            for (let j = 0; j < cols; j += 1) {
                residual[i]![j] = residual[i]![j]! - column[i]! * rowFactor[j]!;
            }
        }

        yield {
            stepNumber: step,
            entities: makeCells(residual, -1, -1),
            edges: [],
            description: `Subtracting the rank-one product leaves residual norm ${frobenius(residual).toExponential(2)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                ...base,
                phase: "update",
                residual: residual.map((row) => [...row]),
                error: frobenius(residual),
                rankUsed,
                U: U.map((vector) => [...vector]),
                V: V.map((vector) => [...vector]),
            },
        };
        step += 1;
    }

    const reconstructed = Array.from({ length: rows }, (_, i) =>
        Array.from({ length: cols }, (_, j) =>
            U.reduce((total, column, k) => total + column[i]! * V[k]![j]!, 0),
        ),
    );
    const error = Math.sqrt(
        matrix.reduce(
            (total, row, i) =>
                total +
                row.reduce((sum, value, j) => sum + (value - reconstructed[i]![j]!) ** 2, 0),
            0,
        ),
    );

    yield {
        stepNumber: step,
        entities: makeCells(residual, -1, -1),
        edges: [],
        description: `Done: rank ${rankUsed} approximation reconstructs the matrix with error ${error.toExponential(2)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            ...base,
            phase: "done",
            residual: residual.map((row) => [...row]),
            error,
            rankUsed,
            U: U.map((vector) => [...vector]),
            V: V.map((vector) => [...vector]),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of reading every entry of a huge matrix, peek at the entry that currently carries the most unexplained mass. Its column and row already describe a large part of the matrix, so peel that rank-one layer off and look at what remains. For a matrix that is really low rank, a few peels leave almost nothing.",
        invariants: [
            "The residual equals the original matrix minus the sum of the rank-one layers chosen so far.",
            "Each chosen column and row are entries of the current residual.",
            "The residual norm never increases after a layer is subtracted.",
        ],
        correctness:
            "At each step the pivot is the largest residual entry. The update subtracts exactly the outer product of the pivot column and the pivot row divided by the pivot, so the pivot entry becomes zero and no other entry grows by the update in the spectral sense. If the original matrix has rank r, the residual after k steps is A minus a rank-k matrix and therefore has rank at most r - k; after r generic steps it is zero, so the factors reconstruct A exactly. For a general matrix the process stops when the largest entry is below tolerance, giving a controlled entrywise residual.",
        complexityRationale:
            "Finding the pivot scans rows times columns entries and the rank-one update touches every entry, so each of at most r iterations costs O(rows * cols). The residual matrix dominates storage, with the factors adding O(r * (rows + cols)).",
        uses: [
            "Compressing dense blocks in hierarchical matrices",
            "Fast integral-equation and boundary-element assembly",
            "Low-rank surrogates for covariance and kernel matrices",
        ],
        references: [
            "Bebendorf, Approximation of Boundary Element Matrices, Numerische Mathematik, 2000",
            "Tyrtyshnikov, Incomplete Cross Approximation in the Mosaic-Skeleton Method, Computing, 2000",
        ],
        workedExample:
            "A 5-by-6 matrix built as the sum of two outer products has rank two. ACA finds the largest residual entry, removes that layer, then finds the largest entry of what is left. After the second layer the residual is zero to rounding, so the third pivot falls below tolerance and the loop stops with two column-row pairs.",
    },
    id: "aca-low-rank",
    name: "Adaptive Cross Approximation",
    category: "numerical-optimization",
    complexity: { time: "O(r * rows * cols)", space: "O(rows * cols)" },
    defaultInput: { rows: 5, cols: 6, rank: 2, seed: 7, tolerance: 1e-9 },
    visualType: "grid",
    run,
    pseudocode: [
        "copy the matrix into a residual",
        "find the largest residual entry at row i and column j",
        "if it is below tolerance stop",
        "append residual column j to U and residual row i divided by the pivot to V",
        "subtract the outer product of the new factors from the residual",
        "repeat until the requested rank; done: return U and V",
    ],
};

export default module;
