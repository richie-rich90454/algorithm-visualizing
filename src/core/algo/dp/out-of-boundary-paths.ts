/**
 * out-of-boundary-paths.ts - Out of Boundary Paths
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts the paths that start at a cell of an rows x cols grid and leave the
 * grid within at most maxMove single-cell moves, modulo 1e9+7. A path that
 * steps outside simply ends there, and every move goes up, down, left, or
 * right.
 *
 * The DP keeps the number of ways to stand on each cell after exactly k
 * moves. Each move redistributes those counts to the four neighbors; moves
 * that point outside the grid are added to the answer instead.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(maxMove * rows * cols)
 *   Space: O(rows * cols)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per grid position holding the current way count.
 *   - The cell being expanded is YELLOW (comparing).
 *   - A neighbor that stays inside is BLUE (active).
 *   - Moves that leave the grid are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Counts only move to valid cells, so the grid total plus the answer is
 *     conserved on every move.
 *   - The answer is a sum of boundary escapes over all move counts up to
 *     maxMove, not just the last one.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const MOD = 1_000_000_007;

/**
 * Build cells for a numeric matrix.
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

/**
 * The boundary path counter.
 *
 * @param input `{ rows, cols, startRow, startCol, maxMove }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            rows?: number;
            cols?: number;
            startRow?: number;
            startCol?: number;
            maxMove?: number;
        } | null) ?? {};
    const rows = Math.max(1, Math.min(4, Math.trunc(task.rows ?? 2)));
    const cols = Math.max(1, Math.min(4, Math.trunc(task.cols ?? 2)));
    const startRow = Math.max(0, Math.min(rows - 1, Math.trunc(task.startRow ?? 0)));
    const startCol = Math.max(0, Math.min(cols - 1, Math.trunc(task.startCol ?? 0)));
    const maxMove = Math.max(0, Math.min(6, Math.trunc(task.maxMove ?? 2)));
    const dirs: Array<[number, number]> = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ];

    let dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    dp[startRow]![startCol] = 1;
    let answer = 0;
    let step = 0;

    const frame = (
        line: number,
        grid: number[][],
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(grid, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        dp,
        new Map([[`${startRow},${startCol}`, "sorted"]]),
        `Set up one way to stand on (${startRow}, ${startCol}) and answer = 0.`,
        { rows, cols, maxMove },
    );

    for (let move = 1; move <= maxMove; move += 1) {
        yield frame(
            1,
            dp,
            new Map(),
            `Move ${move} of ${maxMove}: expand every cell reached after ${move - 1} moves.`,
            { move },
        );
        const next: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
        yield frame(2, next, new Map(), "Clear the next grid before redistributing ways.", { move });

        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const ways = dp[r]?.[c] ?? 0;
                if (ways === 0) continue;
                yield frame(
                    3,
                    dp,
                    new Map([[`${r},${c}`, "comparing"]]),
                    `Cell (${r}, ${c}) has ${ways} way(s); try all four directions.`,
                    { move, r, c, ways },
                );
                for (const [dr, dc] of dirs) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
                        answer = (answer + ways) % MOD;
                        yield frame(
                            4,
                            dp,
                            new Map([[`${r},${c}`, "error"]]),
                            `(${nr}, ${nc}) is outside the grid: add ${ways}, answer = ${answer}.`,
                            { move, answer },
                        );
                    } else {
                        next[nr]![nc] = ((next[nr]?.[nc] ?? 0) + ways) % MOD;
                        yield frame(
                            5,
                            next,
                            new Map([
                                [`${r},${c}`, "comparing"],
                                [`${nr},${nc}`, "active"],
                            ]),
                            `(${nr}, ${nc}) stays inside and receives ${ways} way(s).`,
                            { move, nr, nc },
                        );
                    }
                }
            }
        }

        dp = next;
        yield frame(6, dp, new Map(), `After move ${move}: answer = ${answer}.`, {
            move,
            answer,
        });
    }

    yield frame(
        7,
        dp,
        new Map([[`${startRow},${startCol}`, "sorted"]]),
        `Done: ${answer} paths leave the grid within ${maxMove} move(s).`,
        { answer },
    );
}

/** The out-of-boundary path module, registered with the engine. */
const module: AlgorithmModule = {
    id: "out-of-boundary-paths",
    name: "Out of Boundary Paths",
    category: "dynamic-programming",
    complexity: { time: "O(maxMove * rows * cols)", space: "O(rows * cols)" },
    defaultInput: { rows: 2, cols: 2, startRow: 0, startCol: 0, maxMove: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[start] <- 1 and answer <- 0",
        "for move <- 1 to maxMove",
        "clear the next grid to zero",
        "for each cell with dp[r][c] > 0: for each of the four directions",
        "if the neighbor is outside the grid: answer <- answer + dp[r][c]",
        "else next[neighbor] <- next[neighbor] + dp[r][c]",
        "dp <- next after the whole grid is expanded",
        "done: answer counts every path that leaves the grid within maxMove moves",
    ],
    education: {
        intuition:
            "Think of the ways as tokens spreading over the grid. After k moves each token sits on one cell. A move sends each token to all four neighbors; tokens whose neighbor is outside the board have completed a path and are banked in the answer. The grid DP is just this token flow written as a table.",
        invariants: [
            "dp[r][c] after k moves equals the number of walks of length k from the start to (r, c).",
            "Every counted escape leaves the grid exactly once.",
            "The answer only grows, and stays correct modulo 1e9+7.",
        ],
        correctness:
            "Each walk of length k is either entirely inside the grid or left it earlier and was counted. Expanding every interior cell to its four neighbors enumerates every one-step extension exactly once, so by induction dp holds exactly the length-k walks. Adding an escape whenever a neighbor is outside therefore counts each leaving walk once, and summing over k up to maxMove gives all walks that leave in time.",
        complexityRationale:
            "There are maxMove rounds, and each round touches every cell and its four directions once, so time is O(maxMove * rows * cols). Only two grids are needed at a time, so space is O(rows * cols).",
        uses: [
            "Counting absorbing random walks in a bounded region",
            "Modeling particles that escape a container",
            "A clean example of grid DP with a boundary sink",
        ],
        references: [
            "LeetCode problem 576, Out of Boundary Paths",
            "Grimmett and Stirzaker, Probability and Random Processes, random walk chapters",
        ],
        workedExample:
            "On a 2x2 grid starting at (0,0) with 2 moves: the first move leaves the grid twice (up and left) and reaches (1,0) and (0,1) once each. From those two cells, 4 more moves leave and 4 stay inside, so the answer is 2 + 4 = 6.",
    },
};

export default module;
