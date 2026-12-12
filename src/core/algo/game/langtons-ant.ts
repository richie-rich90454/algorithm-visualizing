/**
 * langtons-ant.ts - Langton's Ant
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A single ant walks on a grid of white and black cells. On a white cell it
 * turns right, paints the cell black, and moves forward; on a black cell it
 * turns left, paints the cell white, and moves forward. Two simple rules
 * produce a few hundred steps of apparent chaos and then, famously, a
 * repeating diagonal "highway". This module runs a bounded number of steps on
 * a toroidal grid so the ant never leaves the board.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps + rows * cols) - one constant-time action per step
 *   Space: O(rows * cols) for the painted grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per grid position; black cells are VISITED, white cells IDLE.
 *   - The ant's cell is YELLOW (active) with the heading in its label.
 *   - meta carries the step, position, heading, and black-cell count.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the state (grid, position, heading) fully determines the walk.
 *   - Toroidal: moving off one edge re-enters on the opposite edge.
 *   - Terminates after the requested step budget.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AntInput {
    rows?: number;
    cols?: number;
    steps?: number;
    row?: number;
    col?: number;
    direction?: number;
}

const HEADINGS = ["north", "east", "south", "west"] as const;
const DELTA: Array<[number, number]> = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
];

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AntInput | null) ?? {};
    const rows = clampInt(task.rows, 9, 3, 15);
    const cols = clampInt(task.cols, 9, 3, 15);
    const steps = clampInt(task.steps, 32, 1, 120);
    let row = clampInt(task.row, Math.floor(rows / 2), 0, rows - 1);
    let col = clampInt(task.col, Math.floor(cols / 2), 0, cols - 1);
    let direction = ((clampInt(task.direction, 0, 0, 3) % 4) + 4) % 4;

    const black = new Set<string>();
    let step = 0;
    let moves = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const key = `${r},${c}`;
                const isAnt = r === row && c === col;
                const isBlack = black.has(key);
                let state: EntityState = isBlack ? "visited" : "idle";
                if (isAnt) state = "active";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell",
                    label: isAnt ? `ant ${HEADINGS[direction]}` : isBlack ? "1" : "0",
                    value: isBlack ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, black: isBlack, ant: isAnt },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                moves,
                row,
                col,
                direction,
                heading: HEADINGS[direction] as string,
                blackCount: black.size,
                blackCells: [...black].sort(),
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Start the ant at (${row}, ${col}) facing ${HEADINGS[direction]} on a white ${rows} by ${cols} grid.`,
    );

    for (let s = 0; s < steps; s += 1) {
        const key = `${row},${col}`;
        const wasBlack = black.has(key);
        yield frame(
            1,
            `Step ${s + 1}: read the color of (${row}, ${col}): ${wasBlack ? "black" : "white"}.`,
            {
                color: wasBlack ? "black" : "white",
            },
        );

        if (wasBlack) {
            direction = (direction + 3) % 4;
            black.delete(key);
            yield frame(3, `Black cell: turn left to ${HEADINGS[direction]} and paint it white.`, {
                painted: "white",
            });
        } else {
            direction = (direction + 1) % 4;
            black.add(key);
            yield frame(2, `White cell: turn right to ${HEADINGS[direction]} and paint it black.`, {
                painted: "black",
            });
        }

        const [dr, dc] = DELTA[direction] as [number, number];
        row = (row + dr + rows) % rows;
        col = (col + dc + cols) % cols;
        moves += 1;
        yield frame(4, `Move forward to (${row}, ${col}); ${moves} move(s) done.`);
    }

    yield frame(5, `Step budget of ${steps} exhausted; the ant stops at (${row}, ${col}).`);
    yield frame(6, `Done: ${black.size} black cell(s) after ${moves} move(s).`, { done: true });
}

const module: AlgorithmModule = {
    id: "langtons-ant",
    name: "Langton's Ant",
    category: "game",
    complexity: { time: "O(steps + rows * cols)", space: "O(rows * cols)" },
    defaultInput: { rows: 9, cols: 9, steps: 32, row: 4, col: 4, direction: 0 },
    visualType: "grid",
    run,
    pseudocode: [
        "start the ant at (r, c) facing north on an all-white grid",
        "while steps remain: read the color of the ant's cell",
        "on a white cell, turn right and paint it black",
        "on a black cell, turn left and paint it white",
        "move one cell forward (wrapping at the edges) and count the step",
        "repeat until the step budget is exhausted",
        "done: report the ant's position, heading, and the black cells",
    ],
    education: {
        intuition:
            "The ant has no map and no goal. It only reads one cell and applies two rules, yet the trail starts as a messy blob and later locks into a repeating diagonal highway. It is a compact demonstration that simple local rules can generate both chaos and long-range order.",
        invariants: [
            "The grid changes only at the ant's current cell, one cell per step.",
            "The heading always changes by exactly one quarter turn: right on white, left on black.",
            "The ant's position is always a valid grid cell because moves wrap around the torus.",
        ],
        correctness:
            "Each step reads the color, updates the heading and the cell, then moves one unit in the new heading. That is exactly the two-rule definition, so the simulated trail equals the true Langton walk for the same number of steps. On the finite torus the walk is a deterministic function of a finite state, so it is eventually periodic; the step budget guarantees termination regardless.",
        complexityRationale:
            "Every step touches one cell and does constant work, so the walk costs O(steps). Building each displayed frame costs O(rows * cols), and the painted set holds at most one entry per cell, giving O(rows * cols) space.",
        uses: [
            "Teaching emergence and simple agents",
            "A standard example of a Turing-complete cellular system",
            "Recreational investigation of the repeating highway pattern",
        ],
        references: [
            "Langton, Studying artificial life with cellular automata, Physica D, 1986",
            "Wolfram, A New Kind of Science, Chapter 2 (agent-based automata)",
            "Gajardo, Moreira, and Goles, Complexity of Langton's ant, Discrete Applied Mathematics, 2002",
        ],
        workedExample:
            "On a white cell the ant turns right, paints black, and moves. Four right turns trace a small square, all painted black. The fifth step lands on black, so the ant turns left and the pattern breaks, which is the moment the orderly start becomes the familiar chaotic trail.",
    },
};

export default module;
