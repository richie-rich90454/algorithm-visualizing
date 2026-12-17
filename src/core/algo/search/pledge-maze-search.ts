/**
 * pledge-maze-search.ts – Pledge Algorithm for Maze Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Pledge algorithm escapes a maze using only a wall sensor and a turn
 * counter. The robot first walks straight in a fixed direction (north here).
 * When it hits a wall it turns right once and starts following the wall with
 * its left hand, adding one to the counter for every left turn and removing
 * one for every right turn. Wall following continues until the counter is back
 * to zero, which means the robot again faces its original direction; then it
 * leaves the wall and resumes walking north. Unlike plain wall following,
 * Pledge is not trapped by isolated wall islands, because the counter only
 * returns to zero after the robot has fully untwisted around an obstacle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(cells) actions in a bounded maze before it escapes or loops
 *   Space: O(cells) for the visited trail shown; O(1) for the robot state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Walls are dark idle cells; open cells start as unvisited.
 *   - The robot's cell is YELLOW (active) and cells it walked are PINK.
 *   - The cell it faces is highlighted; the exit E is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Solves any finite planar maze that has an exit, even with islands.
 *   - The counter never rises above zero: it leaves the wall exactly at zero.
 *   - It may revisit corridors, always with a different counter value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MazeTask {
    maze?: string[];
    start?: { row?: number; col?: number };
    goal?: { row?: number; col?: number };
    maxSteps?: number;
}

interface Point {
    row: number;
    col: number;
}

// A wall island sits in the middle of the field, so plain wall following
// would circle it forever while Pledge escapes it.
const DEFAULT_MAZE = [
    "#########",
    "#...E...#",
    "#.......#",
    "#..###..#",
    "#..###..#",
    "#.......#",
    "#...S...#",
    "#########",
];

const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];

const leftOf = (direction: number): number => (direction + 3) % 4;
const rightOf = (direction: number): number => (direction + 1) % 4;

const bearingName = (direction: number): string =>
    ["north", "east", "south", "west"][direction] ?? "north";

function render(
    grid: string[][],
    rows: number,
    cols: number,
    robot: Point,
    visited: Set<string>,
    goal: Point,
    ahead: Point | null,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const char = grid[r]?.[c] ?? "#";
            const wall = char === "#";
            let state: EntityState = wall ? "idle" : "unvisited";
            if (r === goal.row && c === goal.col) state = "sorted";
            if (visited.has(`${r},${c}`)) state = "visited";
            if (r === robot.row && c === robot.col) state = "active";
            if (ahead !== null && r === ahead.row && c === ahead.col) state = "comparing";
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: char === " " ? "." : char,
                value: wall ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, wall },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MazeTask | null) ?? {};
    const raw =
        Array.isArray(task.maze) && task.maze.length > 0
            ? task.maze.map((line) => String(line))
            : DEFAULT_MAZE;
    const rows = raw.length;
    const cols = Math.max(...raw.map((line) => line.length), 1);
    const grid: string[][] = raw.map((line) => line.padEnd(cols, "#").split(""));

    let start: Point = { row: 1, col: 1 };
    let goal: Point = { row: Math.max(0, rows - 2), col: Math.max(0, cols - 2) };
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if (grid[r]?.[c] === "S") start = { row: r, col: c };
            if (grid[r]?.[c] === "E") goal = { row: r, col: c };
        }
    }
    const readPoint = (
        value: { row?: number; col?: number } | undefined,
        fallback: Point,
    ): Point => {
        if (value && Number.isInteger(value.row) && Number.isInteger(value.col)) {
            const row = value.row as number;
            const col = value.col as number;
            if (row >= 0 && row < rows && col >= 0 && col < cols) return { row, col };
        }
        return fallback;
    };
    start = readPoint(task.start, start);
    goal = readPoint(task.goal, goal);
    const maxSteps = Math.max(1, Math.min(2000, Math.trunc(task.maxSteps ?? 200)));

    const open = (row: number, col: number): boolean =>
        row >= 0 && row < rows && col >= 0 && col < cols && grid[row]?.[col] !== "#";

    let row = start.row;
    let col = start.col;
    let facing = 0;
    let turns = 0;
    let steps = 0;
    let step = 0;
    const visited = new Set<string>([`${row},${col}`]);

    const emit = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
        reached = false,
    ): VisualFrame => {
        const aheadRow = row + (DR[facing] as number);
        const aheadCol = col + (DC[facing] as number);
        const ahead =
            aheadRow >= 0 && aheadRow < rows && aheadCol >= 0 && aheadCol < cols
                ? { row: aheadRow, col: aheadCol }
                : null;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: render(grid, rows, cols, { row, col }, visited, goal, ahead),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                row,
                col,
                facing,
                turns,
                steps,
                reached,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Robot starts at (${row}, ${col}) facing north with turn counter 0.`, 0);

    while (!(row === goal.row && col === goal.col) && steps < maxSteps) {
        if (turns === 0) {
            const aheadRow = row + (DR[facing] as number);
            const aheadCol = col + (DC[facing] as number);
            if (open(aheadRow, aheadCol)) {
                row = aheadRow;
                col = aheadCol;
                steps += 1;
                visited.add(`${row},${col}`);
                yield emit(`Compass mode: walk north to (${row}, ${col}).`, 1);
                continue;
            }
            facing = rightOf(facing);
            turns -= 1;
            steps += 1;
            yield emit(
                `Wall ahead – turn right to face ${bearingName(facing)} and put the wall on the left (counter ${turns}).`,
                2,
            );
            continue;
        }

        const leftDirection = leftOf(facing);
        if (open(row + (DR[leftDirection] as number), col + (DC[leftDirection] as number))) {
            facing = leftDirection;
            turns += 1;
            row += DR[facing] as number;
            col += DC[facing] as number;
            steps += 1;
            visited.add(`${row},${col}`);
            yield emit(
                `Left hand on the wall: turn left to face ${bearingName(facing)} and move to (${row}, ${col}) (counter ${turns}).`,
                3,
            );
            if (turns === 0) {
                yield emit("Counter is zero again – leave the wall and resume north.", 5);
            }
        } else if (open(row + (DR[facing] as number), col + (DC[facing] as number))) {
            row += DR[facing] as number;
            col += DC[facing] as number;
            steps += 1;
            visited.add(`${row},${col}`);
            yield emit(
                `Wall continues straight: move ${bearingName(facing)} to (${row}, ${col}) (counter ${turns}).`,
                4,
            );
        } else {
            facing = rightOf(facing);
            turns -= 1;
            steps += 1;
            yield emit(`Corner: turn right to face ${bearingName(facing)} (counter ${turns}).`, 4);
        }
    }

    const reached = row === goal.row && col === goal.col;
    yield emit(
        reached
            ? `Exit E reached at (${row}, ${col}) after ${steps} actions.`
            : `Stopped after ${steps} actions without reaching E.`,
        6,
        {},
        reached,
    );
    yield emit(
        reached
            ? `Done: Pledge escaped the maze in ${steps} actions.`
            : "Done: no exit was found within the step limit.",
        7,
        {},
        reached,
    );
}

/** The Pledge Maze Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Walk straight toward a fixed direction. Whenever a wall blocks you, hug it with your left hand and count your turns; once the count is back to zero you face the original direction again, so you can leave the wall and keep going.",
        invariants: [
            "While following a wall, the turn counter is at most zero.",
            "The robot leaves the wall only when the counter is exactly zero.",
            "At counter zero the robot faces the original preferred direction.",
        ],
        correctness:
            "If the robot never escapes, its trajectory eventually repeats as a simple closed loop. A counterclockwise loop has four more left turns than right turns, which would push the counter above zero, impossible because the robot exits at zero. So any endless loop runs clockwise and lowers the counter by four per lap, meaning the robot stays glued to one wall forever. But a maze with an exit has no such closed wall component reachable from the start, so the robot must escape.",
        complexityRationale:
            "Each action moves or turns once, and in a bounded maze the robot either reaches the exit or repeats a state, so the work is linear in the number of maze cells times a small constant. The robot itself stores one position, one heading, and one counter; the visited trail kept for the drawing costs one entry per cell.",
        uses: [
            "Robot navigation with only a contact sensor and odometry",
            "Escaping unknown buildings or mazes without a map",
            "Teaching invariants and the difference between wall following and Pledge",
        ],
        references: [
            "R. Klein and T. Kamphans, Der Pledge-Algorithmus, Algorithmus der Woche, 2008",
            "Abelson and diSessa, Turtle Geometry, MIT Press",
        ],
        workedExample:
            "In a field with a rectangular island, the robot walks north, hits the island, turns right, and circles it with the left hand. Left turns raise the counter that right turns lowered, and after one full lap it is zero again. The robot resumes north and clears the island, whereas a plain left-hand follower would keep circling.",
    },
    id: "pledge-maze-search",
    name: "Pledge Maze Search",
    category: "searching",
    complexity: { time: "O(cells)", space: "O(cells)" },
    // The exit sits north of the start behind a wall island.
    defaultInput: { maze: DEFAULT_MAZE },
    visualType: "grid",
    run,
    pseudocode: [
        "start at S facing north with turn counter t ← 0",
        "when t = 0: step forward if the cell ahead is open",
        "when blocked: turn right and begin left-hand wall following",
        "wall mode: turn left when possible and t ← t + 1",
        "wall mode: otherwise go straight, or turn right with t ← t − 1",
        "when t returns to 0: leave the wall and resume north",
        "stop as soon as the exit E is reached",
        "done: report the number of actions walked",
    ],
};

export default module;
