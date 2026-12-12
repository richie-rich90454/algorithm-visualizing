/**
 * 2048-expectimax-dp.ts – 2048 Expectimax
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * 2048 is a game of skill against a random tile spawn. Expectimax models it
 * with two alternating node types:
 *
 *   max node:     V(b) = max over slides of score(slide) + W(b')
 *   chance node:  W(b) = average over empty cells and tile values of V(b')
 *
 * A depth limit plus a memo table keeps the recursion finite and makes it a
 * dynamic program over (board, depth) states.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states · directions · empty cells)
 *   Space: O(states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tiles changed by the current move are YELLOW (comparing).
 *   - A spawned tile is BLUE (active).
 *   - The best direction so far is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Each slide is deterministic; only the spawn is stochastic.
 *   - A 2 spawns with probability 0.9 and a 4 with probability 0.1.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Default board and search depth. */
const DEFAULT_BOARD = [
    [2, 4, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
];
const DEFAULT_DEPTH = 2;
const DIRECTIONS = ["left", "right", "up", "down"] as const;
type Direction = (typeof DIRECTIONS)[number];

/** Deep copy of a board. */
function cloneBoard(board: number[][]): number[][] {
    return board.map((row) => [...row]);
}

/** Stable key for a board. */
function boardKey(board: number[][]): string {
    return board.map((row) => row.join(",")).join("|");
}

/**
 * Slide one line toward index 0 and merge equal neighbors once.
 *
 * @param line A row or column.
 * @returns The new line and the score gained by merges.
 */
function slideLine(line: number[]): { line: number[]; gained: number } {
    const tiles = line.filter((value) => value !== 0);
    const result: number[] = [];
    let gained = 0;
    for (let index = 0; index < tiles.length; index += 1) {
        const value = tiles[index] ?? 0;
        if (index + 1 < tiles.length && tiles[index + 1] === value) {
            const merged = value * 2;
            result.push(merged);
            gained += merged;
            index += 1;
        } else {
            result.push(value);
        }
    }
    while (result.length < line.length) {
        result.push(0);
    }
    return { line: result, gained };
}

/**
 * Slide the whole board in one direction.
 *
 * @param board Current board.
 * @param direction One of left, right, up, down.
 * @returns The new board, the merge score, and whether anything moved.
 */
function slide(board: number[][], direction: Direction): { board: number[][]; score: number; moved: boolean } {
    const next = cloneBoard(board);
    let score = 0;
    if (direction === "left" || direction === "right") {
        for (let row = 0; row < next.length; row += 1) {
            const source = next[row] ?? [];
            const line = direction === "right" ? [...source].reverse() : [...source];
            const result = slideLine(line);
            score += result.gained;
            next[row] = direction === "right" ? result.line.reverse() : result.line;
        }
    } else {
        const size = next.length;
        for (let col = 0; col < size; col += 1) {
            const column = next.map((row) => row[col] ?? 0);
            const line = direction === "down" ? [...column].reverse() : column;
            const result = slideLine(line);
            score += result.gained;
            const finalLine = direction === "down" ? result.line.reverse() : result.line;
            for (let row = 0; row < size; row += 1) {
                const target = next[row];
                if (target) {
                    target[col] = finalLine[row] ?? 0;
                }
            }
        }
    }
    return { board: next, score, moved: boardKey(next) !== boardKey(board) };
}

/** Positional heuristic: tile mass plus a bonus for open cells. */
function heuristic(board: number[][]): number {
    let total = 0;
    let empty = 0;
    for (const row of board) {
        for (const value of row) {
            total += value;
            if (value === 0) {
                empty += 1;
            }
        }
    }
    return total + 12 * empty;
}

/**
 * Grid cells for a board.
 *
 * @param board Current board.
 * @param states Optional visual overrides keyed by `row,col`.
 * @returns Sixteen cell entities.
 */
function makeCells(board: number[][], states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    board.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value === 0 ? "·" : String(value),
                value,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

/**
 * The 2048 Expectimax generator.
 *
 * @param input `{ board, depth }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { board?: number[][]; depth?: number } | null) ?? {};
    const start = task.board ?? DEFAULT_BOARD;
    const depth = typeof task.depth === "number" ? task.depth : DEFAULT_DEPTH;

    let step = 0;
    let frames = 0;
    const MAX_FRAMES = 250;
    const memoMax = new Map<string, number>();
    const memoChance = new Map<string, number>();

    const emit = function* (
        line: number,
        description: string,
        board: number[][],
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
        force = false,
    ): Generator<VisualFrame, void, unknown> {
        if (!force && frames >= MAX_FRAMES) {
            return;
        }
        frames += 1;
        yield {
            stepNumber: step,
            entities: makeCells(board, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
        step += 1;
    };

    const changedStates = (before: number[][], after: number[][]): Map<string, EntityState> => {
        const states = new Map<string, EntityState>();
        after.forEach((row, r) => {
            row.forEach((value, c) => {
                if (value !== (before[r]?.[c] ?? 0)) {
                    states.set(`${r},${c}`, "comparing");
                }
            });
        });
        return states;
    };

    yield* emit(0, `Board set up; searching to depth ${depth}.`, start, new Map(), { depth });

    function* maxValue(board: number[][], remaining: number): Generator<VisualFrame, number, unknown> {
        if (remaining <= 0) {
            const value = heuristic(board);
            yield* emit(6, `Depth limit: heuristic value ${value}.`, board, new Map(), { value });
            return value;
        }
        const key = `${boardKey(board)}|${remaining}`;
        const cached = memoMax.get(key);
        if (cached !== undefined) {
            yield* emit(7, `Max state is memoized: ${cached.toFixed(2)}.`, board, new Map([["0,0", "sorted"]]), { value: cached });
            return cached;
        }
        yield* emit(7, "Max state is not memoized yet; expand it.", board, new Map(), { value: 0 });

        let best = Number.NEGATIVE_INFINITY;
        for (const direction of DIRECTIONS) {
            yield* emit(1, `Max node: try sliding ${direction}.`, board, new Map(), { depth: remaining });
            const result = slide(board, direction);
            if (!result.moved) {
                yield* emit(3, `Sliding ${direction} leaves the board unchanged; skip it.`, board, new Map(), { direction });
                continue;
            }
            yield* emit(
                2,
                `Slide ${direction} merges tiles for ${result.score} points.`,
                result.board,
                changedStates(board, result.board),
                { score: result.score },
            );
            const value = result.score + (yield* chanceValue(result.board, remaining - 1));
            if (value > best) {
                best = value;
                yield* emit(8, `New best direction ${direction}: ${value.toFixed(2)}.`, result.board, new Map(), {
                    direction,
                    value,
                });
            }
        }
        memoMax.set(key, best);
        yield* emit(9, `Store the max value ${best.toFixed(2)}.`, board, new Map(), { value: best });
        return best;
    }

    function* chanceValue(board: number[][], remaining: number): Generator<VisualFrame, number, unknown> {
        if (remaining <= 0) {
            const value = heuristic(board);
            yield* emit(6, `Depth limit after the slide: heuristic value ${value}.`, board, new Map(), { value });
            return value;
        }
        const empties: Array<[number, number]> = [];
        board.forEach((row, r) => {
            row.forEach((value, c) => {
                if (value === 0) {
                    empties.push([r, c]);
                }
            });
        });
        if (empties.length === 0) {
            const value = heuristic(board);
            yield* emit(4, `No empty cell: the board is full, heuristic ${value}.`, board, new Map(), { value });
            return value;
        }
        const key = `${boardKey(board)}|${remaining}`;
        const cached = memoChance.get(key);
        if (cached !== undefined) {
            yield* emit(7, `Chance state is memoized: ${cached.toFixed(2)}.`, board, new Map(), { value: cached });
            return cached;
        }
        yield* emit(4, `Chance node: ${empties.length} empty cells will each receive a tile.`, board, new Map(), {
            empties: empties.length,
        });

        let total = 0;
        for (const [r, c] of empties) {
            for (const [tile, probability] of [
                [2, 0.9],
                [4, 0.1],
            ] as const) {
                const spawned = cloneBoard(board);
                const target = spawned[r];
                if (target) {
                    target[c] = tile;
                }
                yield* emit(
                    5,
                    `Place a ${tile} at (${r + 1}, ${c + 1}) with probability ${probability}.`,
                    spawned,
                    new Map([[`${r},${c}`, "active"]]),
                    { tile, probability },
                );
                total += (probability * (yield* maxValue(spawned, remaining - 1))) / empties.length;
            }
        }
        memoChance.set(key, total);
        yield* emit(9, `Store the chance value ${total.toFixed(2)}.`, board, new Map(), { value: total });
        return total;
    }

    const answer = yield* maxValue(start, depth);
    yield* emit(10, `Best expected value at depth ${depth}: ${answer.toFixed(2)}.`, start, new Map(), { value: answer }, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A 2048 player chooses a slide, then the game drops a 2 or 4 into a random empty cell. Expectimax separates those two kinds of decision: max nodes pick the best slide, chance nodes average over every spawn. Because the same board and depth recur through different move orders, memoizing each value turns the game tree into a DP.",
        invariants: [
            "A slide never creates or destroys tile mass; merges combine two tiles into one of their sum.",
            "Each merge doubles a tile and adds its new value to the score.",
            "Chance probabilities sum to one: 0.9 for a 2 and 0.1 for a 4, uniformly over empty cells.",
            "At a fixed depth, a memoized value depends only on the board and the remaining depth.",
        ],
        correctness:
            "Expectimax computes the minimax-style value of a stochastic game exactly when the tree is exhausted: max nodes take the maximum and chance nodes the expectation. The depth limit replaces deeper values with a heuristic, so the result is an approximation whose accuracy improves with depth. Memoization is sound because the board and remaining depth fully determine the subtree.",
        complexityRationale:
            "A max node has four children, and a chance node has two children per empty cell. With a depth limit d, the tree has O(4^d · 32^d) nodes in the worst case, but many boards coincide and are cached. Each node costs O(16) to slide and score, and the memo tables store one value per distinct state.",
        uses: [
            "Building 2048 game-playing agents",
            "Teaching expectimax and stochastic game search",
            "Demonstrating state memoization in an exponential search",
        ],
        references: [
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 5 on expectimax",
            "Cirulli, 2048 game rules and tile spawn probabilities, 2014",
            "Bellman, Dynamic Programming, 1957",
        ],
        workedExample:
            "On the row 2 2 with depth 1, sliding left merges to 4 and gains 4 points. The chance node at depth 0 returns the heuristic 4 + 12·15 = 184, so the total is 188. Sliding right gives the same result, while up and down do not change the single row, so the expectimax value is 188.",
    },
    id: "2048-expectimax-dp",
    name: "2048 Expectimax (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(states·directions·empty)", space: "O(states)" },
    defaultInput: { board: DEFAULT_BOARD, depth: DEFAULT_DEPTH },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the 4×4 board and empty memo tables",
        "at a max node, try each of the four slide directions",
        "slide and merge equal neighbors, adding their values to the score",
        "skip a direction that leaves the board unchanged",
        "at a chance node, place a 2 or 4 in each empty cell",
        "weight a 2 with 0.9 and a 4 with 0.1",
        "stop at the depth limit and return the heuristic value",
        "if the board is memoized, reuse its value",
        "keep the direction with the largest expected value",
        "store the value in the memo table",
        "return the best expected value",
    ],
};

export default module;
