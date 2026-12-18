/**
 * sudoku-solver.ts – Sudoku with Constraint Propagation and Backtracking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each empty cell keeps a bitmask of the digits still allowed by its row,
 * column, and box. Whenever a cell has a single candidate it is assigned and
 * its peers lose that digit, a process called propagation. When no cell is
 * forced, the search picks the empty cell with the fewest candidates (the
 * minimum remaining values rule), tries each candidate, and undoes the guess
 * if the branch fails. Contradictions are cells whose candidate mask is zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(9^E) worst case over E empty cells, far less in practice
 *   Space: O(81) for the board plus O(E) for the assignment trail
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Given clues are BLUE (active) and empty cells are blank.
 *   - The cell under inspection is YELLOW (comparing).
 *   - A propagated or guessed digit is PINK (highlight).
 *   - A dead cell or an undone guess is RED (error).
 *   - The solved grid is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every assignment respects the row, column, and box constraints.
 *   - Propagation never removes a digit from a cell whose value is fixed.
 *   - The trail restores the board exactly when a branch is abandoned.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 9;
const CELLS = 81;
const ALL = 0x1ff;

/** Single bit for a digit, or zero for an empty value. */
function bit(digit: number): number {
    return digit >= 1 && digit <= 9 ? 1 << (digit - 1) : 0;
}

/** Number of set bits. */
function popcount(mask: number): number {
    let value = mask;
    let count = 0;
    while (value !== 0) {
        value &= value - 1;
        count += 1;
    }
    return count;
}

/** Digits present in a mask, ascending. */
function digits(mask: number): number[] {
    const out: number[] = [];
    for (let d = 1; d <= 9; d += 1) {
        if ((mask & bit(d)) !== 0) {
            out.push(d);
        }
    }
    return out;
}

/** Row and column of a cell index. */
function coord(index: number): { row: number; col: number } {
    return { row: Math.floor(index / SIZE), col: index % SIZE };
}

/** Digits still allowed at a cell given the current board. */
function candidateMask(board: number[], index: number): number {
    const { row, col } = coord(index);
    let used = 0;
    for (let k = 0; k < SIZE; k += 1) {
        used |= bit(board[row * SIZE + k] ?? 0);
        used |= bit(board[k * SIZE + col] ?? 0);
    }
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 3; c += 1) {
            used |= bit(board[(boxRow + r) * SIZE + boxCol + c] ?? 0);
        }
    }
    return ALL & ~used;
}

/** True when no row, column, or box repeats a digit. */
function cluesValid(board: number[]): boolean {
    for (let unit = 0; unit < SIZE; unit += 1) {
        const rowSeen = new Set<number>();
        const colSeen = new Set<number>();
        const boxSeen = new Set<number>();
        for (let k = 0; k < SIZE; k += 1) {
            const rowDigit = board[unit * SIZE + k] ?? 0;
            const colDigit = board[k * SIZE + unit] ?? 0;
            const boxRow = Math.floor(unit / 3) * 3 + Math.floor(k / 3);
            const boxCol = (unit % 3) * 3 + (k % 3);
            const boxDigit = board[boxRow * SIZE + boxCol] ?? 0;
            if (rowDigit !== 0) {
                if (rowSeen.has(rowDigit)) return false;
                rowSeen.add(rowDigit);
            }
            if (colDigit !== 0) {
                if (colSeen.has(colDigit)) return false;
                colSeen.add(colDigit);
            }
            if (boxDigit !== 0) {
                if (boxSeen.has(boxDigit)) return false;
                boxSeen.add(boxDigit);
            }
        }
    }
    return true;
}

/** Parse an 81-character grid of digits and dots. */
function parseGrid(text: string): number[] | null {
    if (text.length !== CELLS) {
        return null;
    }
    const board = new Array<number>(CELLS).fill(0);
    for (let i = 0; i < CELLS; i += 1) {
        const ch = text[i] ?? ".";
        if (ch === "." || ch === "0") {
            board[i] = 0;
        } else if (ch >= "1" && ch <= "9") {
            board[i] = ch.charCodeAt(0) - 48;
        } else {
            return null;
        }
    }
    return board;
}

/**
 * The Sudoku generator.
 *
 * @param input `{ grid }`, an 81-character string.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { grid?: string } | null) ?? {};
    const fallback =
        "530070000600195000098000060800060003400803001700020006060000280000419005000080079";
    const parsed = typeof task.grid === "string" ? parseGrid(task.grid) : null;
    const board = parsed ?? (parseGrid(fallback) as number[]);
    const given = board.map((value) => value !== 0);
    const trail: number[] = [];
    let solution: number[] | null = null;
    let step = 0;
    let aborted = false;
    let nodes = 0;
    const NODE_LIMIT = 200000;

    const defaultState = (index: number): EntityState => {
        if (given[index]) return "active";
        return (board[index] ?? 0) !== 0 ? "sorted" : "idle";
    };

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = board.map((value, index) => {
            const { row, col } = coord(index);
            return {
                id: `cell-${index}`,
                type: "cell" as const,
                label: value === 0 ? "." : String(value),
                value,
                state: states.get(index) ?? defaultState(index),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, given: given[index] ?? false },
            };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                empties: board.filter((value) => value === 0).length,
                ...extra,
            },
        };
    };

    const undo = (checkpoint: number): void => {
        while (trail.length > checkpoint) {
            const index = trail.pop();
            if (index !== undefined) {
                board[index] = 0;
            }
        }
    };

    yield frame(new Map(), "Load the 9x9 grid and prepare to build candidate masks.", 0);
    step += 1;

    if (!cluesValid(board)) {
        yield frame(
            new Map(),
            "The given clues already repeat a digit, so the grid has no solution.",
            0,
        );
        step += 1;
        yield frame(new Map(), "Done: no solution exists.", 7, { solved: false, solution: "" });
        return;
    }

    function* solve(depth: number): Generator<VisualFrame, boolean, unknown> {
        if (aborted || nodes > NODE_LIMIT) {
            aborted = true;
            return false;
        }
        nodes += 1;
        const checkpoint = trail.length;

        for (;;) {
            let forced = -1;
            let contradiction = -1;
            for (let index = 0; index < CELLS; index += 1) {
                if ((board[index] ?? 0) !== 0) continue;
                const mask = candidateMask(board, index);
                if (mask === 0) {
                    contradiction = index;
                    break;
                }
                if (popcount(mask) === 1) {
                    forced = index;
                    break;
                }
            }

            if (contradiction >= 0) {
                const { row, col } = coord(contradiction);
                yield frame(
                    new Map([[contradiction, "error"]]),
                    `Cell (${row}, ${col}) has no candidate left: contradiction, so backtrack.`,
                    4,
                    { row, col, depth },
                );
                step += 1;
                undo(checkpoint);
                return false;
            }

            if (forced < 0) break;

            const mask = candidateMask(board, forced);
            const digit = digits(mask)[0] as number;
            board[forced] = digit;
            trail.push(forced);
            const { row, col } = coord(forced);
            yield frame(
                new Map([[forced, "sorted"]]),
                `Only ${digit} fits at (${row}, ${col}); assign it and prune its peers.`,
                3,
                { row, col, digit, depth },
            );
            step += 1;
        }

        let empty = -1;
        for (let index = 0; index < CELLS; index += 1) {
            if ((board[index] ?? 0) === 0) {
                empty = index;
                break;
            }
        }

        if (empty === -1) {
            solution = [...board];
            const states = new Map<number, EntityState>();
            for (let index = 0; index < CELLS; index += 1) {
                states.set(index, "sorted");
            }
            yield frame(states, "The grid is full and consistent: a solution is found.", 6, {
                solved: true,
                solution: board.join(""),
                depth,
            });
            step += 1;
            return true;
        }

        let best = -1;
        let bestMask = 0;
        let bestCount = 10;
        for (let index = 0; index < CELLS; index += 1) {
            if ((board[index] ?? 0) !== 0) continue;
            const mask = candidateMask(board, index);
            const count = popcount(mask);
            if (count < bestCount) {
                best = index;
                bestMask = mask;
                bestCount = count;
            }
        }

        const { row, col } = coord(best);
        yield frame(
            new Map([[best, "comparing"]]),
            `Choose (${row}, ${col}) with ${bestCount} candidate(s): minimum remaining values.`,
            1,
            { row, col, candidates: bestCount, depth },
        );
        step += 1;

        for (const digit of digits(bestMask)) {
            board[best] = digit;
            trail.push(best);
            yield frame(new Map([[best, "highlight"]]), `Try ${digit} at (${row}, ${col}).`, 2, {
                row,
                col,
                digit,
                depth,
            });
            step += 1;

            if (yield* solve(depth + 1)) {
                return true;
            }

            board[best] = 0;
            trail.pop();
            yield frame(
                new Map([[best, "error"]]),
                `Undo ${digit} at (${row}, ${col}) and try the next candidate.`,
                5,
                {
                    row,
                    col,
                    digit,
                    depth,
                },
            );
            step += 1;
        }

        undo(checkpoint);
        return false;
    }

    const solved = yield* solve(0);
    if (!solved) {
        yield frame(
            new Map(),
            aborted
                ? "Done: the search budget was exhausted before a conclusion."
                : "Done: the search exhausted every branch, so no solution exists.",
            7,
            {
                solved: false,
                solution: "",
                aborted,
            },
        );
    } else {
        yield frame(new Map(), "Done: the solved grid is returned.", 7, {
            solved: true,
            solution: (solution as number[] | null)?.join("") ?? "",
        });
    }
}

/** The Sudoku Solver module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Sudoku is an exact-cover puzzle. Each cell forbids digits in its row, column, and box, so a bitmask tracks what is still possible. Forced cells cascade, and when the cascade stalls you guess in the most constrained cell and take the guess back if it leads nowhere.",
        invariants: [
            "Every filled cell agrees with its row, column, and box.",
            "A cell's candidate mask excludes every digit already placed among its peers.",
            "The trail records exactly the assignments made since the last checkpoint.",
        ],
        correctness:
            "Propagation only assigns a digit that no peer uses, so it preserves consistency. If a cell has an empty mask, no completion exists in that branch, so pruning it cannot lose a solution. The minimum-remaining-values choice is a heuristic; trying every candidate in the chosen cell is exhaustive, so if any completion exists one of the branches reaches it. Undoing restores the checkpoint exactly, so abandoned branches leave no trace. When the board is full and consistent it is a valid solution.",
        complexityRationale:
            "Each node does O(81) work for propagation and selection. In the worst case the search explores a tree of depth E over up to 9 branches, giving O(9^E), but propagation and MRV keep the practical tree tiny. The board and trail use O(81) space, plus O(E) recursion depth.",
        uses: [
            "Solving Sudoku and other exact-cover puzzles",
            "Teaching constraint propagation and backtracking",
            "Modeling assignment problems with local constraints",
        ],
        references: [
            "Norvig, Solving Every Sudoku Puzzle, 2006",
            "Knuth, Dancing Links, in Stanford Technical Report, 2000",
        ],
        workedExample:
            "The classic 30-clue grid solves to 534678912 672195348 198342567 859761423 426853791 713924856 961537284 287419635 345286179. Propagation fills most cells, and the remaining guesses are either confirmed or undone.",
    },
    id: "sudoku-solver",
    name: "Sudoku Solver",
    category: "math",
    complexity: { time: "O(9^E) worst case", space: "O(81)" },
    defaultInput: {
        grid: "100007090030020008009600500005300900010080002600004000300000010040000007007000300",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start from the 81-cell grid and build a candidate mask for every empty cell",
        "choose the empty cell with the fewest candidates",
        "try each candidate in order",
        "repeat: assign every cell with exactly one candidate and prune its peers",
        "if a cell has no candidates, the branch is contradictory, so backtrack",
        "otherwise undo the guess and try the next candidate",
        "if the grid is full and consistent, return it",
        "done: return the solved grid, or report that none exists",
    ],
};

export default module;
