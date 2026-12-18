/**
 * latin-square.ts - Enumerate Latin squares by backtracking.
 *
 * A Latin square of order n is an n by n grid over n symbols where every row
 * and every column is a permutation. The search fills cells row by row, tries
 * the symbols that are still legal, and undoes each choice so that every
 * completion is counted exactly once.
 *
 *   Time:  exponential in n^2 (backtracking over all squares)
 *   Space: O(n^2) for the grid and the recursion
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeGrid(
    grid: number[][],
    current: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const n = grid.length;
    const entities: VisualEntity[] = [];
    for (let row = 0; row < n; row += 1) {
        for (let col = 0; col < n; col += 1) {
            const value = grid[row]![col]!;
            const key = `${row}-${col}`;
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value >= 0 ? String(value) : "",
                value,
                state:
                    states.get(key) ??
                    (row * n + col === current ? "comparing" : value >= 0 ? "sorted" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, value },
            });
        }
    }
    return entities;
}

const FRAME_LIMIT = 4990;

function* capFrames<T>(gen: Generator<T, void, unknown>): Generator<T, void, unknown> {
    let emitted = 0;
    for (const frame of gen) {
        if (emitted < FRAME_LIMIT) {
            emitted += 1;
            yield frame;
        }
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" ? Math.trunc(task.n) : 3;
    const n = Math.max(1, Math.min(4, requested));

    const grid: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(-1));
    let step = 0;
    let solutions = 0;
    let placements = 0;
    let backtracks = 0;
    let truncated = false;
    const NODE_LIMIT = 200000;

    const frame = (
        current: number,
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeGrid(grid, current, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            n,
            solutions,
            placements,
            backtracks,
            grid: grid.map((row) => row.slice()),
            ...meta,
        },
    });

    yield frame(-1, new Map(), `Count every ${n} by ${n} Latin square.`, 0);
    step += 1;

    function hasInRow(row: number, symbol: number): boolean {
        return grid[row]!.includes(symbol);
    }

    function hasInColumn(col: number, symbol: number): boolean {
        return grid.some((row) => row[col] === symbol);
    }

    function* solve(cell: number): Generator<VisualFrame, void, unknown> {
        if (placements > NODE_LIMIT) {
            truncated = true;
            return;
        }
        if (cell === n * n) {
            solutions += 1;
            const states = new Map<string, EntityState>();
            for (let row = 0; row < n; row += 1) {
                for (let col = 0; col < n; col += 1) states.set(`${row}-${col}`, "highlight");
            }
            yield frame(-1, states, `Complete square number ${solutions}.`, 4, {
                solution: solutions,
            });
            step += 1;
            return;
        }

        const row = Math.floor(cell / n);
        const col = cell % n;
        yield frame(cell, new Map(), `Move to cell (${row}, ${col}).`, 1, { row, col });
        step += 1;

        for (let symbol = 0; symbol < n; symbol += 1) {
            if (hasInRow(row, symbol) || hasInColumn(col, symbol)) continue;

            grid[row]![col] = symbol;
            placements += 1;
            yield frame(
                cell,
                new Map([[`${row}-${col}`, "comparing"]]),
                `Place symbol ${symbol} at (${row}, ${col}).`,
                2,
                { row, col, symbol },
            );
            step += 1;

            yield* solve(cell + 1);

            grid[row]![col] = -1;
            backtracks += 1;
            yield frame(
                cell,
                new Map([[`${row}-${col}`, "error"]]),
                `Undo (${row}, ${col}) to try the next symbol.`,
                3,
                { row, col, symbol },
            );
            step += 1;
        }
    }

    yield* capFrames(solve(0));
    step = Math.min(step, FRAME_LIMIT + 1);

    yield frame(
        -1,
        new Map(),
        truncated
            ? `Search stopped after the node limit with at least ${solutions} Latin square(s) of order ${n} (${placements} placements).`
            : `There are ${solutions} Latin square(s) of order ${n}, found with ${placements} placement(s).`,
        5,
        { total: solutions, truncated },
    );
}

const module: AlgorithmModule = {
    id: "latin-square",
    name: "Latin Square Enumeration",
    category: "math",
    complexity: { time: "O(n^(n^2)) worst case", space: "O(n^2)" },
    defaultInput: { n: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty n by n grid and a solution count of zero",
        "move through the cells row by row",
        "try each symbol that is absent from the current row and column",
        "undo the cell and try the next symbol when its subtree is finished",
        "when every cell is filled, count one Latin square",
        "return the total number of squares",
    ],
    education: {
        intuition:
            "A Latin square is a Sudoku-style grid without boxes: each symbol appears exactly once in every row and column. Filling row by row, choosing only legal symbols, and undoing each choice after its subtree is explored visits every valid square exactly once and counts them.",
        invariants: [
            "The partial grid never repeats a symbol in a row or column.",
            "Every solution is reached by exactly one sequence of placements, so nothing is double counted.",
            "After a subtree returns, the grid is restored to its state before the placement.",
        ],
        correctness:
            "A symbol is placed only when it is missing from both the row and the column, so every leaf of the search tree is a Latin square. Conversely every Latin square corresponds to exactly one path of legal choices, because the algorithm considers every symbol at every cell. Undoing after the recursive call restores the state, so the traversal neither misses nor repeats a square, and the counter equals the exact number.",
        complexityRationale:
            "The number of Latin squares grows very quickly with n, and the search visits a node for each partial square, so the worst case is exponential in n^2. The grid and the recursion use O(n^2) space.",
        uses: [
            "Designing balanced experiment layouts",
            "Constructing error-correcting codes and orthogonal arrays",
            "Teaching exhaustive search and combinatorial counting",
        ],
        references: [
            "Colbourn and Dinitz, Handbook of Combinatorial Designs, 2nd edition, CRC Press, 2006",
            "Stone, Enumeration of Latin Squares, Journal of Combinatorial Theory, 1973",
        ],
        workedExample:
            "For n = 3 there are 12 Latin squares. One of them is the cyclic grid [[0, 1, 2], [1, 2, 0], [2, 0, 1]].",
    },
};

export default module;
