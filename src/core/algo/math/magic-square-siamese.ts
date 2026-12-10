/**
 * magic-square-siamese.ts - The Siamese (de la Loubere) method for odd order.
 *
 * An odd-order magic square places 1 in the top middle cell. Each next number
 * moves one row up and one column right, wrapping around the border. If that
 * cell is already occupied, the number instead goes directly below the
 * previous cell. The construction fills every cell exactly once and every row,
 * column, and main diagonal ends up with the same sum, n(n^2 + 1)/2.
 *
 *   Time:  O(n^2)
 *   Space: O(n^2) for the grid
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Flatten a grid into cell entities.
 *
 * @param grid The square.
 * @param states Optional "row-col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(grid: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const out: VisualEntity[] = [];
    grid.forEach((record, row) => {
        record.forEach((value, col) => {
            out.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === 0 ? "" : String(value),
                value,
                state: states.get(`${row}-${col}`) ?? (value === 0 ? "idle" : "visited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        });
    });
    return out;
}

/**
 * The Siamese magic square generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    let n = Math.max(3, Math.min(9, typeof task.n === "number" ? Math.trunc(task.n) : 5));
    if (n % 2 === 0) n = n >= 9 ? n - 1 : n + 1;

    const grid: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const magic = (n * (n * n + 1)) / 2;
    let step = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(grid, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { n, magic, grid: grid.map((record) => record.slice()), ...meta },
    });

    yield frame(0, `Build a ${n} by ${n} magic square; each line must sum to ${magic}.`);

    let row = 0;
    let col = Math.floor(n / 2);
    grid[row][col] = 1;
    yield frame(1, `Place 1 at the top middle cell (${row}, ${col}).`, new Map([[`${row}-${col}`, "active"]]), {
        value: 1,
        row,
        col,
    });

    for (let value = 2; value <= n * n; value += 1) {
        yield frame(2, `Place the next number ${value}.`, new Map([[`${row}-${col}`, "visited"]]), {
            value,
            row,
            col,
        });

        let nextRow = (row - 1 + n) % n;
        let nextCol = (col + 1) % n;
        yield frame(
            3,
            `Move up and right to (${nextRow}, ${nextCol}).`,
            new Map([[`${nextRow}-${nextCol}`, "comparing"]]),
            { value, row: nextRow, col: nextCol },
        );

        const occupied = grid[nextRow][nextCol] !== 0;
        if (occupied) {
            nextRow = (row + 1) % n;
            nextCol = col;
            yield frame(
                4,
                `(${nextRow}, ${nextCol}) would be occupied by ${grid[(row - 1 + n) % n]?.[(col + 1) % n]}, so drop below to (${nextRow}, ${nextCol}).`,
                new Map([
                    [`${(row - 1 + n) % n}-${(col + 1) % n}`, "error"],
                    [`${nextRow}-${nextCol}`, "comparing"],
                ]),
                { value, row: nextRow, col: nextCol, conflict: true },
            );
        }

        grid[nextRow][nextCol] = value;
        yield frame(
            5,
            `Write ${value} at (${nextRow}, ${nextCol}).`,
            new Map([[`${nextRow}-${nextCol}`, "active"]]),
            { value, row: nextRow, col: nextCol, conflict: occupied },
        );
        row = nextRow;
        col = nextCol;
    }

    const done = new Map<string, EntityState>();
    grid.forEach((record, r) => record.forEach((_value, c) => done.set(`${r}-${c}`, "sorted")));
    yield frame(6, `Done: all ${n * n} numbers placed, every line sums to ${magic}.`, done, {
        filled: n * n,
    });
}

/** The Siamese magic square module. */
const module: AlgorithmModule = {
    id: "magic-square-siamese",
    name: "Magic Square (Siamese Method)",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { n: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty n by n grid",
        "place 1 in the top middle cell",
        "for each number k from 2 to n squared",
        "move one row up and one column right, wrapping around",
        "if that cell is occupied, move one row down from the previous cell",
        "place k in the chosen cell",
        "done: every row, column, and diagonal sums to the magic constant",
    ],
    education: {
        intuition:
            "For odd n the Siamese construction is a simple walk on the torus. Moving up and right spreads consecutive numbers across rows and columns, and the one exception, dropping down when the target is taken, keeps the pattern from collapsing. The wraparound treats the square as if its edges were glued.",
        invariants: [
            "After placing k, the grid contains each of 1..k exactly once.",
            "Every placed number sits one up-right step from its predecessor unless that cell was occupied.",
            "The current position always holds the most recently placed number.",
        ],
        correctness:
            "The walk visits n^2 distinct cells: the up-right step cycles through cells with a fixed offset from the diagonal, and the drop-down move lands on an empty cell exactly when the up-right one is occupied. Since a cell is never overwritten, all numbers 1..n^2 are placed once. For odd n, the standard argument shows each row, column, and main diagonal contains exactly one number from each residue class modulo n, so all sums equal n(n^2+1)/2.",
        complexityRationale:
            "The loop places n^2 numbers and each placement does constant work on a grid with n^2 cells, so time is O(n^2). Storing the grid takes O(n^2) space.",
        uses: [
            "Recreational mathematics and puzzle construction",
            "Teaching modular arithmetic on a torus",
            "Generating balanced Latin-square-like designs",
        ],
        references: [
            "Ball and Coxeter, Mathematical Recreations and Essays, 13th edition",
            "Andrews, Magic Squares and Cubes, Dover, 1960",
        ],
        workedExample:
            "For n = 3, 1 goes in the top middle. The walk places 2 at the bottom right, 3 at the middle left, then 4 would leave the square up-right into the occupied cell of 1, so it drops below 3. Continuing gives rows 8 1 6, 3 5 7, and 4 9 2, whose eight lines all sum to 15.",
    },
};

export default module;
