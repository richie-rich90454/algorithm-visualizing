/**
 * count-paths-with-k-turns.ts - Monotone grid paths with exactly K turns
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts paths from the top-left to the bottom-right of a grid that move only
 * right or down and change direction exactly K times. The state remembers the
 * last direction and the number of turns so far:
 *
 *   right[r][c][t] = paths reaching (r, c) whose last move was right
 *   down[r][c][t]  = paths reaching (r, c) whose last move was down
 *
 * Moving in the same direction keeps t; changing direction moves to t + 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols * K)
 *   Space: O(rows * cols * K)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell shows its right/down counts for the current turn layer.
 *   - The source cell is YELLOW (comparing) and the target is PINK (active).
 *   - The final cell is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A one-row or one-column grid has exactly one path and zero turns.
 *   - The first move does not count as a turn.
 *   - The total over all t recovers the binomial count of monotone paths.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Cube = number[][][];

function cube(rows: number, cols: number, turns: number): Cube {
    return Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => new Array<number>(turns + 1).fill(0)),
    );
}

function layer(grid: Cube, t: number): number[][] {
    return grid.map((row) => row.map((cell) => cell[t] ?? 0));
}

function makeCells(
    rows: number,
    cols: number,
    right: Cube,
    down: Cube,
    t: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const rr = right[r]?.[c]?.[t] ?? 0;
            const dd = down[r]?.[c]?.[t] ?? 0;
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: `→${rr} ↓${dd}`,
                value: rr + dd,
                state: states.get(`${r},${c}`) ?? (rr + dd > 0 ? "highlight" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, right: rr, down: dd },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: number; cols?: number; turns?: number } | null) ?? {};
    const rows =
        Number.isInteger(task.rows) && (task.rows ?? 0) > 0 ? Math.min(task.rows as number, 12) : 3;
    const cols =
        Number.isInteger(task.cols) && (task.cols ?? 0) > 0 ? Math.min(task.cols as number, 12) : 3;
    const turns =
        Number.isInteger(task.turns) && (task.turns ?? 0) >= 0
            ? Math.min(task.turns as number, 12)
            : 1;

    const right = cube(rows, cols, turns);
    const down = cube(rows, cols, turns);
    if (cols > 1) right[0]![1]![0] = 1;
    if (rows > 1) down[1]![0]![0] = 1;

    let step = 0;
    const frame = (
        description: string,
        line: number,
        t: number,
        states: Map<string, EntityState>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rows, cols, right, down, t, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { t, rows, cols, turns, ...meta },
    });

    yield frame(
        "Seed the first right and down moves with zero turns.",
        0,
        0,
        new Map([["0,0", "comparing"]]),
        {},
    );

    if (rows === 1 || cols === 1) {
        const answer = turns === 0 ? 1 : 0;
        yield frame(
            `A single row or column has one path with zero turns, so the count is ${answer}.`,
            7,
            turns,
            new Map([[`${rows - 1},${cols - 1}`, "sorted"]]),
            { answer },
        );
        return;
    }

    for (let t = 0; t <= turns; t += 1) {
        yield frame(`Turn layer t = ${t}.`, 1, t, new Map(), {});
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const rr = right[r]![c]![t] ?? 0;
                const dd = down[r]![c]![t] ?? 0;
                if (rr + dd === 0) continue;
                yield frame(
                    `Process cell (${r}, ${c}) on layer ${t}.`,
                    2,
                    t,
                    new Map([[`${r},${c}`, "comparing"]]),
                    { r, c },
                );

                if (rr > 0 && c + 1 < cols) {
                    right[r]![c + 1]![t] = (right[r]![c + 1]![t] ?? 0) + rr;
                    yield frame(
                        `Move right: right[${r}][${c + 1}][${t}] += ${rr}.`,
                        3,
                        t,
                        new Map([
                            [`${r},${c}`, "comparing"],
                            [`${r},${c + 1}`, "active"],
                        ]),
                        { r, c, amount: rr },
                    );
                }
                if (rr > 0 && r + 1 < rows && t + 1 <= turns) {
                    down[r + 1]![c]![t + 1] = (down[r + 1]![c]![t + 1] ?? 0) + rr;
                    yield frame(
                        `Turn down: down[${r + 1}][${c}][${t + 1}] += ${rr}.`,
                        4,
                        t,
                        new Map([
                            [`${r},${c}`, "comparing"],
                            [`${r + 1},${c}`, "active"],
                        ]),
                        { r, c, amount: rr },
                    );
                }
                if (dd > 0 && r + 1 < rows) {
                    down[r + 1]![c]![t] = (down[r + 1]![c]![t] ?? 0) + dd;
                    yield frame(
                        `Move down: down[${r + 1}][${c}][${t}] += ${dd}.`,
                        5,
                        t,
                        new Map([
                            [`${r},${c}`, "comparing"],
                            [`${r + 1},${c}`, "active"],
                        ]),
                        { r, c, amount: dd },
                    );
                }
                if (dd > 0 && c + 1 < cols && t + 1 <= turns) {
                    right[r]![c + 1]![t + 1] = (right[r]![c + 1]![t + 1] ?? 0) + dd;
                    yield frame(
                        `Turn right: right[${r}][${c + 1}][${t + 1}] += ${dd}.`,
                        6,
                        t,
                        new Map([
                            [`${r},${c}`, "comparing"],
                            [`${r},${c + 1}`, "active"],
                        ]),
                        { r, c, amount: dd },
                    );
                }
            }
        }
    }

    const answer =
        (right[rows - 1]![cols - 1]![turns] ?? 0) + (down[rows - 1]![cols - 1]![turns] ?? 0);
    yield frame(
        `Answer: ${answer} monotone paths with exactly ${turns} turns.`,
        7,
        turns,
        new Map([[`${rows - 1},${cols - 1}`, "sorted"]]),
        { answer, rightLayer: layer(right, turns), downLayer: layer(down, turns) },
    );
}

const module: AlgorithmModule = {
    id: "count-paths-with-k-turns",
    name: "Count Paths with K Turns",
    category: "dynamic-programming",
    complexity: { time: "O(rows * cols * K)", space: "O(rows * cols * K)" },
    defaultInput: { rows: 3, cols: 3, turns: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up right[0][0][0] <- 1 and down[0][0][0] <- 1",
        "for each turn count t from 0 to K",
        "for each cell (r, c) in row-major order",
        "moving right keeps t: right[r][c+1][t] += right[r][c][t]",
        "moving down from right adds a turn: down[r+1][c][t+1] += right[r][c][t]",
        "moving down keeps t: down[r+1][c][t] += down[r][c][t]",
        "moving right from down adds a turn: right[r][c+1][t+1] += down[r][c][t]",
        "answer <- right[R-1][C-1][K] + down[R-1][C-1][K]",
    ],
    education: {
        intuition:
            "A monotone path is a sequence of right and down moves. The only thing the future needs to know about the past is the last direction and how many turns have happened. Splitting the count by direction makes each transition simple: same direction keeps the turn count, opposite direction increments it.",
        invariants: [
            "right[r][c][t] counts paths to (r, c) ending with a right move and t turns.",
            "down[r][c][t] counts paths to (r, c) ending with a down move and t turns.",
            "Processing cells in row-major order guarantees predecessors are final.",
        ],
        correctness:
            "Every path to (r, c) ends in either a right or a down move, so the two tables partition the paths. A right move comes from (r, c-1): it either continues a right move with t turns or turns from a down move with t-1 turns. The down transition is symmetric. Summing the two tables at the target over t = K counts exactly the paths with K turns, and induction on the cell order proves each entry correct.",
        complexityRationale:
            "There are rows * cols cells and K + 1 turn layers, with constant work per state, so time and space are O(rows * cols * K).",
        uses: [
            "Robot and vehicle routing with a turning cost",
            "Counting lattice paths with direction-dependent penalties",
            "A template for adding a direction dimension to grid DP",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, dynamic programming",
            "GeeksforGeeks, Count number of paths with exactly k turns",
        ],
        workedExample:
            "On a 3x3 grid with K = 1 there are six monotone paths total: two have zero turns and two have one turn, so the answer is 2. The paths are R-D-D-R and D-R-R-D.",
    },
};

export default module;
