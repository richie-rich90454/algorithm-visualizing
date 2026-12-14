/**
 * gold-mine.ts - Gold Mine
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A miner starts in any cell of the first column and moves right, right-up, or
 * right-down, collecting the gold in every visited cell. Working backward,
 *
 *   dp[row][col] = gold[row][col] + max(dp[row][col+1],
 *                                      dp[row-1][col+1],
 *                                      dp[row+1][col+1])
 *
 * is the most gold obtainable from (row, col) to the last column.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols)
 *   Space: O(rows * cols)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells show the best gold reachable from that cell to the right edge.
 *   - The cell being filled is YELLOW (comparing); the three forward neighbors
 *     are PINK (highlight); finished cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The last column is already final, since no move leaves it.
 *   - The answer is the maximum over the first column.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_GRID: number[][] = [
    [1, 3, 1, 5],
    [2, 2, 4, 1],
    [5, 0, 2, 3],
];

/**
 * Build cells for the gold grid.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" -> state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { grid?: number[][] } | null) ?? {};
    const source = Array.isArray(task.grid) && task.grid.length > 0 ? task.grid : DEFAULT_GRID;
    const rows = source.length;
    const cols = Math.max(...source.map((r) => (Array.isArray(r) ? r.length : 0)));
    const gold: number[][] = [];
    for (let r = 0; r < rows; r += 1) {
        const row = source[r] ?? [];
        const out: number[] = [];
        for (let c = 0; c < cols; c += 1) out.push(Number(row[c]) || 0);
        gold.push(out);
    }
    const dp: number[][] = gold.map((r) => [...r]);
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, new Map(), "Start with dp equal to the gold values.", { rows, cols });

    for (let col = cols - 2; col >= 0; col -= 1) {
        yield frame(1, new Map(), `Fill column ${col} from the values to its right.`, { col });
        for (let row = 0; row < rows; row += 1) {
            yield frame(
                2,
                new Map<string, EntityState>([[`${row},${col}`, "active"]]),
                `Consider cell (${row}, ${col}).`,
                { row, col },
            );
            const right = dp[row]?.[col + 1] ?? 0;
            const up = row > 0 ? (dp[row - 1]?.[col + 1] ?? 0) : 0;
            const down = row < rows - 1 ? (dp[row + 1]?.[col + 1] ?? 0) : 0;
            const best = Math.max(right, up, down);
            const states = new Map<string, EntityState>([[`${row},${col}`, "comparing"]]);
            states.set(`${row},${col + 1}`, "highlight");
            if (row > 0) states.set(`${row - 1},${col + 1}`, "highlight");
            if (row < rows - 1) states.set(`${row + 1},${col + 1}`, "highlight");
            yield frame(
                3,
                states,
                `Best forward move is ${best} (right ${right}, up ${up}, down ${down}).`,
                { row, col, best },
            );
            dp[row]![col] = (gold[row]?.[col] ?? 0) + best;
            yield frame(
                4,
                new Map<string, EntityState>([[`${row},${col}`, "sorted"]]),
                `dp[${row}][${col}] = ${gold[row]?.[col] ?? 0} + ${best} = ${dp[row]?.[col] ?? 0}.`,
                { row, col, value: dp[row]?.[col] ?? 0 },
            );
        }
    }

    let answer = 0;
    let startRow = 0;
    for (let row = 0; row < rows; row += 1) {
        const value = dp[row]?.[0] ?? 0;
        if (value > answer) {
            answer = value;
            startRow = row;
        }
    }
    yield frame(5, new Map<string, EntityState>([[`${startRow},0`, "sorted"]]), `Best start is row ${startRow} with ${answer} gold.`, {
        answer,
        startRow,
    });
    const finished = new Map<string, EntityState>();
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) finished.set(`${row},${col}`, "sorted");
    }
    yield frame(6, finished, `Done: the miner can collect ${answer} gold.`, { answer });
}

const module: AlgorithmModule = {
    id: "gold-mine",
    name: "Gold Mine",
    category: "dynamic-programming",
    complexity: { time: "O(rows * cols)", space: "O(rows * cols)" },
    defaultInput: { grid: DEFAULT_GRID },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp <- copy of gold",
        "for col from width-2 down to 0",
        "for row from 0 to height-1",
        "best <- max of the three cells to the right (0 if off the grid)",
        "dp[row][col] <- gold[row][col] + best",
        "answer <- max over rows of dp[row][0]",
        "done: answer is the most gold collectible",
    ],
    education: {
        intuition:
            "Every path moves strictly rightward, so the best haul from a cell depends only on the best hauls from the three cells it can step into. Filling columns from right to left means those values are already known when a cell is processed.",
        invariants: [
            "After column col is processed, dp[row][col] is the most gold from (row, col) to the last column.",
            "The last column never changes because no move leaves it.",
            "Each cell reads only cells in column col+1, which are final.",
        ],
        correctness:
            "Any route from (row, col) takes one of the three forward moves and then continues optimally. Taking the maximum of the three continuation values plus the current cell's gold therefore matches the best route. Induction from the last column backward proves every dp entry is exact, and the best first-column entry is the global answer because the miner may start anywhere in column zero.",
        complexityRationale:
            "Each of the rows * cols cells is processed once with constant work, so time is O(rows * cols). The dp table mirrors the grid, giving O(rows * cols) space, reducible to O(cols) by keeping one column.",
        uses: [
            "Maximum-value paths through a grid",
            "Resource collection with local movement rules",
            "A clean example of backward induction on a lattice",
        ],
        references: [
            "GeeksforGeeks, Gold Mine Problem",
            "Bellman, Dynamic Programming, principle of optimality",
        ],
        workedExample:
            "For the grid 1 3 1 5 / 2 2 4 1 / 5 0 2 3, start at the bottom-left 5, step up-right to 2, right to 4, and up-right to 5, collecting 16 gold.",
    },
};

export default module;
