/**
 * sort-matrix-diagonally.ts - Sort the Matrix Diagonally
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cells that share the same value of row - column form one diagonal running
 * from the lower left to the upper right. Every diagonal is independent, so
 * the matrix is diagonally sorted exactly when each diagonal is sorted on its
 * own. The algorithm visits each diagonal once, collects its values, sorts
 * them ascending, and writes them back along the same cells.
 *
 * Diagonals are visited starting from the left column (bottom to top) and then
 * from the top row (left to right), which covers every diagonal exactly once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r * c * log(min(r, c))) - each cell is sorted with its diagonal
 *   Space: O(min(r, c)) - the collected values of one diagonal
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells are drawn on a grid.
 *   - The diagonal being processed is PINK (highlight).
 *   - The smallest collected value is YELLOW (comparing) while sorting.
 *   - Cells already written back are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The multiset of values is preserved: only positions change.
 *   - Row and column counts never change.
 *   - A single row or a single column is just sorted normally.
 *   - Ragged rows are padded with 0 so the matrix is rectangular.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

const DEFAULT_INPUT: Matrix = [
    [3, 3, 1, 1],
    [2, 2, 1, 2],
    [1, 1, 1, 2],
];

function readMatrix(input: unknown): Matrix {
    if (!Array.isArray(input)) return DEFAULT_INPUT.map((row) => [...row]);
    const rows = input
        .filter((row): row is unknown[] => Array.isArray(row))
        .map((row) =>
            row.filter(
                (value): value is number => typeof value === "number" && Number.isFinite(value),
            ),
        );
    if (rows.length === 0) return [];
    const width = Math.max(...rows.map((row) => row.length));
    return rows.map((row) => Array.from({ length: width }, (_, col) => row[col] ?? 0));
}

function makeCells(grid: Matrix, states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const entities: VisualEntity[] = [];
    grid.forEach((row, r) => {
        row.forEach((value, c) => {
            const key = `${r}-${c}`;
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(key) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const grid = readMatrix(input);
    const rows = grid.length;
    const cols = rows > 0 ? (grid[0]?.length ?? 0) : 0;
    let step = 0;
    let done = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(grid, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, sortedDiagonals: done, ...extra },
    });

    yield frame("Start with the unsorted matrix.", 0);
    step += 1;

    const diagonalCells = (rowStart: number, colStart: number): Array<[number, number]> => {
        const cells: Array<[number, number]> = [];
        let r = rowStart;
        let c = colStart;
        while (r < rows && c < cols) {
            cells.push([r, c]);
            r += 1;
            c += 1;
        }
        return cells;
    };

    const process = function* (
        rowStart: number,
        colStart: number,
        line: number,
    ): Generator<VisualFrame, void, unknown> {
        const cells = diagonalCells(rowStart, colStart);
        if (cells.length === 0) return;

        const states = new Map<string, EntityState>(
            cells.map(([r, c]) => [`${r}-${c}`, "highlight"] as [string, EntityState]),
        );
        yield frame(`Diagonal ${rowStart - colStart} has ${cells.length} cell(s).`, line, states, {
            diagonal: rowStart - colStart,
        });
        step += 1;

        const values = cells.map(([r, c]) => grid[r]?.[c] ?? 0);
        yield frame(`Collect [${values.join(", ")}] from the diagonal.`, 3, states, {
            diagonal: rowStart - colStart,
            length: values.length,
        });
        step += 1;

        values.sort((a, b) => a - b);
        const sortedStates = new Map<string, EntityState>(
            cells.map(([r, c]) => [`${r}-${c}`, "comparing"] as [string, EntityState]),
        );
        yield frame(`Sort the collected values to [${values.join(", ")}].`, 4, sortedStates, {
            diagonal: rowStart - colStart,
            values,
        });
        step += 1;

        cells.forEach(([r, c], offset) => {
            const row = grid[r];
            if (row) row[c] = values[offset] ?? 0;
        });
        done += 1;
        const written = new Map<string, EntityState>(
            cells.map(([r, c]) => [`${r}-${c}`, "sorted"] as [string, EntityState]),
        );
        yield frame(
            `Write the sorted values back along diagonal ${rowStart - colStart}.`,
            5,
            written,
            { diagonal: rowStart - colStart, values },
        );
        step += 1;
    };

    for (let rowStart = rows - 1; rowStart >= 0; rowStart -= 1) {
        yield* process(rowStart, 0, 1);
    }
    for (let colStart = 1; colStart < cols; colStart += 1) {
        yield* process(0, colStart, 2);
    }

    const allSorted = new Map<string, EntityState>();
    grid.forEach((row, r) => row.forEach((_, c) => allSorted.set(`${r}-${c}`, "sorted")));
    yield frame(`Done: all ${done} diagonals are sorted.`, 6, allSorted, { diagonal: 0 });
}

const module: AlgorithmModule = {
    id: "sort-matrix-diagonally",
    name: "Sort the Matrix Diagonally",
    category: "sorting",
    complexity: { time: "O(r * c * log(min(r, c)))", space: "O(min(r, c))" },
    defaultInput: DEFAULT_INPUT,
    visualType: "grid",
    run,
    pseudocode: [
        "read the matrix with r rows and c columns",
        "for each diagonal starting on the left column, bottom to top",
        "for each diagonal starting on the top row, left to right",
        "collect the values along this diagonal",
        "sort the collected values ascending",
        "write them back along the same diagonal",
        "done: every diagonal is sorted",
    ],
    education: {
        intuition:
            "Cells on the same diagonal never share a row or a column with cells on another diagonal, so sorting one diagonal cannot disturb another. The whole matrix is diagonally sorted once each of its r + c - 1 diagonals is sorted on its own.",
        invariants: [
            "Every diagonal processed so far is sorted ascending.",
            "Unprocessed diagonals still hold exactly their original multiset of values.",
            "The total number of cells and the matrix dimensions never change.",
        ],
        correctness:
            "Each pass collects all values of one diagonal, sorts them, and writes them back to the same cells. Since a diagonal's cell set is fixed, this makes that diagonal sorted and leaves every other diagonal untouched. After all diagonals are visited, each one is sorted, which is the definition of a diagonally sorted matrix. The multiset of values is preserved because sorting only permutes the collected values.",
        complexityRationale:
            "There are r + c - 1 diagonals and together they contain r * c cells. A diagonal has at most min(r, c) cells, so sorting it costs O(min(r, c) log min(r, c)); summed over all diagonals this is O(r * c * log(min(r, c))). Only one diagonal's values are stored at a time, giving O(min(r, c)) extra space.",
        uses: [
            "Rearranging sampled data that lies on diagonals",
            "Warming up two-dimensional index arithmetic",
            "A model for independent subproblem decomposition",
        ],
        references: [
            "LeetCode 1329, Sort the Matrix Diagonally",
            "Sedgewick and Wayne, Algorithms, Section 2.1 (sorting)",
        ],
        workedExample:
            "For [[3, 3, 1, 1], [2, 2, 1, 2], [1, 1, 1, 2]] the diagonal with r - c = 0 holds [3, 2, 1], which becomes [1, 2, 3]. Repeating this on every diagonal gives [[1, 1, 1, 1], [1, 2, 2, 2], [1, 2, 3, 3]].",
    },
};

export default module;
