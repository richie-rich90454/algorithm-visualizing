/**
 * game-of-life.ts - Conway's Game of Life
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Game of Life is a zero-player cellular automaton on a rectangular grid.
 * Every cell is alive or dead, and all cells update at the same time from the
 * previous generation: a live cell with two or three live neighbors survives,
 * a dead cell with exactly three live neighbors is born, and every other cell
 * dies or stays dead. The rule is tiny yet produces gliders, blinkers, and
 * still lifes, which is why it is the canonical example of emergence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations * rows * cols) - eight neighbor checks per cell
 *   Space: O(rows * cols) for the current and next grids
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per grid position; live cells are GREEN (active), dead IDLE.
 *   - The cell under evaluation is YELLOW (comparing), a birth is HIGHLIGHT,
 *     and a death is RED (error).
 *   - meta carries the generation, the population, and the live coordinates.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the next generation depends only on the current one.
 *   - Synchronous: every cell reads the previous grid, never a half-updated one.
 *   - Terminates after the requested number of generations.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LifeInput {
    rows?: number;
    cols?: number;
    generations?: number;
    cells?: Array<[number, number]>;
}

const DEFAULT_CELLS: Array<[number, number]> = [
    [1, 2],
    [2, 3],
    [3, 1],
    [3, 2],
    [3, 3],
];

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function normalize(input: unknown): {
    rows: number;
    cols: number;
    generations: number;
    cells: Set<string>;
} {
    const task = (input as LifeInput | null) ?? {};
    const rows = clampInt(task.rows, 6, 3, 12);
    const cols = clampInt(task.cols, 6, 3, 12);
    const generations = clampInt(task.generations, 4, 0, 12);
    const raw = Array.isArray(task.cells) ? task.cells : DEFAULT_CELLS;
    const cells = new Set<string>();
    for (const entry of raw) {
        if (!Array.isArray(entry)) continue;
        const r = Math.trunc(Number(entry[0]));
        const c = Math.trunc(Number(entry[1]));
        if (r >= 0 && r < rows && c >= 0 && c < cols) cells.add(`${r},${c}`);
    }
    return { rows, cols, generations, cells };
}

function neighbors(
    live: Set<string>,
    row: number,
    col: number,
    rows: number,
    cols: number,
): number {
    let count = 0;
    for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
            if (dr === 0 && dc === 0) continue;
            const r = row + dr;
            const c = col + dc;
            if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
            if (live.has(`${r},${c}`)) count += 1;
        }
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { rows, cols, generations, cells } = normalize(input);
    let live = new Set(cells);
    let step = 0;
    let generationNumber = 0;

    const frame = (
        line: number,
        description: string,
        current: { row: number; col: number } | null,
        nextAlive: boolean | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const key = `${r},${c}`;
                const alive = live.has(key);
                const isCurrent = current !== null && current.row === r && current.col === c;
                let state: EntityState = alive ? "active" : "idle";
                if (isCurrent) {
                    if (nextAlive === null) {
                        state = "comparing";
                    } else if (nextAlive && alive) {
                        state = "sorted";
                    } else if (nextAlive && !alive) {
                        state = "highlight";
                    } else if (!nextAlive && alive) {
                        state = "error";
                    } else {
                        state = "comparing";
                    }
                }
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell",
                    label: alive ? "1" : "0",
                    value: alive ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, alive },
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
                generation: generationNumber,
                rows,
                cols,
                population: live.size,
                liveCells: [...live].sort(),
                current: current ? `${current.row},${current.col}` : "",
                nextAlive: nextAlive === null ? "unknown" : nextAlive,
                ...extra,
            },
        };
    };

    yield frame(0, `Start with ${live.size} live cells on a ${rows} by ${cols} grid.`, null, null);

    for (let g = 0; g < generations; g += 1) {
        const next = new Set<string>();
        yield frame(1, `Generation ${g + 1}: count the eight neighbors of every cell.`, null, null);

        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const key = `${r},${c}`;
                const alive = live.has(key);
                const count = neighbors(live, r, c, rows, cols);
                const willLive = count === 3 || (alive && count === 2);
                if (willLive) next.add(key);
                if (willLive && alive) {
                    yield frame(
                        2,
                        `(${r},${c}) is alive with ${count} neighbors: it survives.`,
                        { row: r, col: c },
                        true,
                        {
                            neighbors: count,
                        },
                    );
                } else if (willLive) {
                    yield frame(
                        3,
                        `(${r},${c}) is dead with exactly 3 neighbors: it is born.`,
                        { row: r, col: c },
                        true,
                        {
                            neighbors: count,
                        },
                    );
                } else {
                    yield frame(
                        4,
                        alive
                            ? `(${r},${c}) is alive with ${count} neighbors: it dies.`
                            : `(${r},${c}) is dead with ${count} neighbors: it stays dead.`,
                        { row: r, col: c },
                        false,
                        { neighbors: count },
                    );
                }
            }
        }

        live = next;
        generationNumber = g + 1;
        yield frame(
            5,
            `Generation ${generationNumber} complete: population ${live.size}.`,
            null,
            null,
        );
    }

    yield frame(
        6,
        `Done after ${generations} generation(s): ${live.size} live cells remain.`,
        null,
        null,
        {
            done: true,
        },
    );
}

const module: AlgorithmModule = {
    id: "game-of-life",
    name: "Conway's Game of Life",
    category: "game",
    complexity: { time: "O(generations * rows * cols)", space: "O(rows * cols)" },
    defaultInput: { rows: 6, cols: 6, generations: 4, cells: DEFAULT_CELLS },
    visualType: "grid",
    run,
    pseudocode: [
        "start from the initial live cells on the grid",
        "for each generation: count the eight neighbors of every cell",
        "a live cell with two or three neighbors stays alive",
        "a dead cell with exactly three neighbors becomes alive",
        "every other cell dies or stays dead",
        "repeat for the requested number of generations",
        "done: report the population of the final grid",
    ],
    education: {
        intuition:
            "Each cell looks only at its eight neighbors and applies one small rule. Nothing is planned globally, yet stable blocks, oscillating blinkers, and gliders that crawl across the board all appear. Watching one generation at a time shows how local decisions compose into global behavior.",
        invariants: [
            "Every cell of a generation is computed from the previous generation only, never from a partially updated grid.",
            "A cell's next state depends only on its own state and the count of its eight live neighbors.",
            "The population can rise or fall, but the grid size stays fixed.",
        ],
        correctness:
            "The update loops over each cell, counts live neighbors in the old set, and applies the rule: survive on 2 or 3, be born on exactly 3. Because the next generation is written to a separate set and swapped in only after every cell is processed, the result is exactly the synchronous definition of the automaton. Repeating the same deterministic update for the requested number of generations therefore yields the true final generation.",
        complexityRationale:
            "Each generation visits rows times cols cells and does a constant amount of work per cell (eight neighbor lookups), so one generation is O(rows * cols) and g generations are O(g * rows * cols). Two grids of that size are live at once, giving O(rows * cols) space.",
        uses: [
            "Teaching emergence, local rules, and synchronous updates",
            "A testbed for cellular-automaton and GPU grid kernels",
            "Recreational patterns such as gliders, guns, and still lifes",
        ],
        references: [
            "Gardner, Mathematical Games: The fantastic combinations of John Conway's new solitaire game 'life', Scientific American, 1970",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays, Volume 4",
            "Wolfram, A New Kind of Science, Chapter 2 (cellular automata)",
        ],
        workedExample:
            "A three-cell horizontal blinker is alive with 2 neighbors at its ends and 1 in the middle, so the ends survive, while the cells above and below the middle each see 3 live cells and are born. The next generation is a vertical blinker, which flips back on the following step, a period-2 oscillator.",
    },
};

export default module;
