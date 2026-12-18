/**
 * largest-plus-sign.ts - Largest Plus Sign
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a grid where 1 marks an available cell and 0 a blocked one, find the
 * largest plus sign made entirely of 1s. For every cell compute the length of
 * the consecutive run of 1s extending up, down, left, and right (the cell
 * itself counts once). The order of the plus at that cell is the minimum of
 * the four arms, and the answer is the largest order over the grid.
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
 *   - Every grid position is a cell.
 *   - The row or column being swept is YELLOW (comparing).
 *   - The best plus center is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Four directional sweeps give every arm length in linear total time.
 *   - The order is limited by the shortest arm, so the minimum is exact.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Arms {
    up: number[][];
    down: number[][];
    left: number[][];
    right: number[][];
}

function makeCells(
    grid: number[][],
    arms: Arms,
    order: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < grid.length; row += 1) {
        const r = grid[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const mine = r[col] ?? 0;
            const o = order[row]?.[col] ?? -1;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: o >= 0 ? String(o) : String(mine),
                value: o >= 0 ? o : mine,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    mine,
                    up: arms.up[row]?.[col] ?? 0,
                    down: arms.down[row]?.[col] ?? 0,
                    left: arms.left[row]?.[col] ?? 0,
                    right: arms.right[row]?.[col] ?? 0,
                    order: o,
                },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { grid?: number[][] } | null) ?? {};
    const grid = (
        Array.isArray(task.grid) && task.grid.length > 0
            ? task.grid
            : [
                  [0, 1, 0],
                  [1, 1, 1],
                  [0, 1, 0],
              ]
    )
        .slice(0, 20)
        .map((row) => (Array.isArray(row) ? row : []).slice(0, 20).map((v) => (Number(v) ? 1 : 0)));
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const arms: Arms = {
        up: Array.from({ length: rows }, () => new Array<number>(cols).fill(0)),
        down: Array.from({ length: rows }, () => new Array<number>(cols).fill(0)),
        left: Array.from({ length: rows }, () => new Array<number>(cols).fill(0)),
        right: Array.from({ length: rows }, () => new Array<number>(cols).fill(0)),
    };
    const order = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(grid, arms, order),
        edges: [],
        description: `Mine grid ${rows} by ${cols}: find the largest plus of 1s.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, cols },
    };
    step += 1;

    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const mine = grid[row]?.[col] ?? 0;
            arms.up[row]![col] = mine ? 1 + (arms.up[row - 1]?.[col] ?? 0) : 0;
        }
        const highlight = new Map<string, EntityState>();
        for (let col = 0; col < cols; col += 1) highlight.set(`${row},${col}`, "comparing");
        yield {
            stepNumber: step,
            entities: makeCells(grid, arms, order, highlight),
            edges: [],
            description: `Up sweep finished row ${row}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows, cols, row },
        };
        step += 1;
    }
    for (let row = rows - 1; row >= 0; row -= 1) {
        for (let col = 0; col < cols; col += 1) {
            const mine = grid[row]?.[col] ?? 0;
            arms.down[row]![col] = mine ? 1 + (arms.down[row + 1]?.[col] ?? 0) : 0;
        }
        const highlight = new Map<string, EntityState>();
        for (let col = 0; col < cols; col += 1) highlight.set(`${row},${col}`, "comparing");
        yield {
            stepNumber: step,
            entities: makeCells(grid, arms, order, highlight),
            edges: [],
            description: `Down sweep finished row ${row}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows, cols, row },
        };
        step += 1;
    }
    for (let col = 0; col < cols; col += 1) {
        for (let row = 0; row < rows; row += 1) {
            const mine = grid[row]?.[col] ?? 0;
            arms.left[row]![col] = mine ? 1 + (arms.left[row]?.[col - 1] ?? 0) : 0;
        }
        const highlight = new Map<string, EntityState>();
        for (let row = 0; row < rows; row += 1) highlight.set(`${row},${col}`, "comparing");
        yield {
            stepNumber: step,
            entities: makeCells(grid, arms, order, highlight),
            edges: [],
            description: `Left sweep finished column ${col}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows, cols, col },
        };
        step += 1;
    }
    for (let col = cols - 1; col >= 0; col -= 1) {
        for (let row = 0; row < rows; row += 1) {
            const mine = grid[row]?.[col] ?? 0;
            arms.right[row]![col] = mine ? 1 + (arms.right[row]?.[col + 1] ?? 0) : 0;
        }
        const highlight = new Map<string, EntityState>();
        for (let row = 0; row < rows; row += 1) highlight.set(`${row},${col}`, "comparing");
        yield {
            stepNumber: step,
            entities: makeCells(grid, arms, order, highlight),
            edges: [],
            description: `Right sweep finished column ${col}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows, cols, col },
        };
        step += 1;
    }

    let answer = 0;
    let bestRow = 0;
    let bestCol = 0;
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const o = Math.min(
                arms.up[row]?.[col] ?? 0,
                arms.down[row]?.[col] ?? 0,
                arms.left[row]?.[col] ?? 0,
                arms.right[row]?.[col] ?? 0,
            );
            order[row]![col] = o;
            if (o > answer) {
                answer = o;
                bestRow = row;
                bestCol = col;
            }
            yield {
                stepNumber: step,
                entities: makeCells(grid, arms, order, new Map([[`${row},${col}`, "comparing"]])),
                edges: [],
                description: `Cell (${row}, ${col}): order = min arms = ${o}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { rows, cols, row, col, order: o },
            };
            step += 1;
        }
    }
    yield {
        stepNumber: step,
        entities: makeCells(grid, arms, order, new Map([[`${bestRow},${bestCol}`, "sorted"]])),
        edges: [],
        description: `Largest plus order ${answer} centered at (${bestRow}, ${bestCol}).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { answer, bestRow, bestCol },
    };
}

const module: AlgorithmModule = {
    id: "largest-plus-sign",
    name: "Largest Plus Sign",
    category: "dynamic-programming",
    complexity: { time: "O(rows\u00b7cols)", space: "O(rows\u00b7cols)" },
    defaultInput: {
        grid: [
            [0, 1, 0],
            [1, 1, 1],
            [0, 1, 0],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up arm tables up, down, left, right over the grid",
        "sweep rows top-down then bottom-up to fill up and down",
        "sweep columns left-right then right-left to fill left and right",
        "order[i][j] <- min(up, down, left, right) at each cell",
        "answer <- max order over the grid",
    ],
    education: {
        intuition:
            "A plus centered at a cell is only as big as its shortest arm. Instead of rescanning four directions per cell, four linear sweeps compute every arm length at once: each sweep carries a running run length along its direction and resets to zero on a blocked cell.",
        invariants: [
            "up[i][j] equals the number of consecutive 1s ending at (i, j) going upward, including the cell.",
            "The same holds for down, left, and right in their directions.",
            "order[i][j] equals the largest k such that a plus of order k fits at the cell.",
        ],
        correctness:
            "For any cell, a plus of order k needs k consecutive 1s in each of the four directions, so k cannot exceed the minimum arm. Conversely the minimum arm is available in all four directions, so a plus of that order fits. The order assignment is therefore exact, and maximizing over cells returns the largest plus.",
        complexityRationale:
            "Each of the four sweeps visits every cell once, so total work is proportional to the number of cells. Four arm tables plus the order table use O(rows*cols) space.",
        uses: [
            "Finding the largest cross-shaped feature in a binary image",
            "Collision or clearance checks on grid maps",
            "A model for multi-directional prefix scans",
        ],
        references: [
            "LeetCode 764, Largest Plus Sign",
            "Prefix-sum sweep technique, competitive programming notes",
        ],
        workedExample:
            "On the 3x3 cross the center cell has all four arms equal to 2, so its order is 2 and no other cell does better.",
    },
};

export default module;
