/**
 * minesweeper-frontier-dp.ts - Minesweeper Frontier DP
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts how many mine placements are consistent with the numbers already
 * revealed on a Minesweeper board. A revealed number reports how many mines
 * touch it, counting all eight neighbors.
 *
 * The count is a frontier DP over columns. After the mine mask of a column is
 * chosen, every number in the column to its left has all of its neighbors
 * known, so it can be checked immediately. The state is therefore just the
 * mine masks of the two most recent columns:
 *
 *   ways[(mask[c-2], mask[c-1])] -> ways[(mask[c-1], mask[c])]
 *
 * when column c-1 is consistent with the three masks. Hidden cells far from
 * any number are free and multiply the answer by two each.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(cols * 2^(3*rows)) - every pair of masks tries every next mask
 *   Space: O(2^(2*rows)) - the pair-mask table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The column under consideration is YELLOW (comparing).
 *   - Mines in the candidate mask are BLUE (active).
 *   - Revealed numbers keep their value and stay neutral.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Revealed cells can never hold a mine.
 *   - Prefix counts add because disjoint mask choices are independent.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBoard(
    board: string[][],
    rows: number,
    cols: number,
    column: number,
    mask: number,
    state: EntityState = "comparing",
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const raw = board[r]?.[c] ?? ".";
            const revealed = raw >= "0" && raw <= "8";
            const mine = c === column && ((mask >> r) & 1) === 1;
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: revealed ? raw : mine ? "*" : ".",
                value: mine ? 1 : 0,
                state: revealed ? "idle" : mine ? "active" : c === column ? state : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, revealed, mine },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { rows?: number; cols?: number; board?: string[][] } | null) ?? {};
    const board: string[][] = task.board ?? [
        [".", "1", ".", "."],
        [".", "2", ".", "."],
        [".", "1", ".", "."],
    ];
    const rows = Math.max(1, Math.min(4, Math.floor(task.rows ?? board.length)));
    const cols = Math.max(1, Math.min(5, Math.floor(task.cols ?? board[0]?.length ?? 4)));
    const masks = 1 << rows;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBoard(board, rows, cols, -1, 0, "idle"),
        edges: [],
        description: `Minesweeper ${rows}x${cols}: revealed numbers constrain the hidden mines.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, cols },
    };
    step += 1;

    const revealedAt = (r: number, c: number): number | null => {
        const raw = board[r]?.[c] ?? ".";
        return raw >= "0" && raw <= "8" ? Number(raw) : null;
    };
    const maskHitsRevealed = (mask: number, c: number): boolean => {
        for (let r = 0; r < rows; r += 1) {
            if (((mask >> r) & 1) === 1 && revealedAt(r, c) !== null) return true;
        }
        return false;
    };
    const validateColumn = (c: number, prev: number, mid: number, next: number): boolean => {
        for (let r = 0; r < rows; r += 1) {
            const clue = revealedAt(r, c);
            if (clue === null) continue;
            if (((mid >> r) & 1) === 1) return false;
            let count = 0;
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    const rr = r + dr;
                    const cc = c + dc;
                    if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
                    const source = cc === c - 1 ? prev : cc === c ? mid : cc === c + 1 ? next : 0;
                    if (((source >> rr) & 1) === 1) count += 1;
                }
            }
            if (count !== clue) return false;
        }
        return true;
    };

    let ways = new Array<number>(masks * masks).fill(0);
    ways[0] = 1; // state (mask[-2], mask[-1]) = (0, 0)

    for (let c = 0; c < cols; c += 1) {
        yield {
            stepNumber: step,
            entities: makeBoard(board, rows, cols, c, 0, "comparing"),
            edges: [],
            description: `Column ${c}: the state holds the mine masks of the two previous columns.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { column: c },
        };
        step += 1;

        const nextWays = new Array<number>(masks * masks).fill(0);
        for (let mask = 0; mask < masks; mask += 1) {
            yield {
                stepNumber: step,
                entities: makeBoard(board, rows, cols, c, mask),
                edges: [],
                description: `Candidate mine mask ${mask.toString(2).padStart(rows, "0")} for column ${c}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { column: c, mask },
            };
            step += 1;

            if (maskHitsRevealed(mask, c)) {
                yield {
                    stepNumber: step,
                    entities: makeBoard(board, rows, cols, c, mask, "error"),
                    edges: [],
                    description: `Mask ${mask} puts a mine on a revealed cell - reject it.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { column: c, mask, rejected: true },
                };
                step += 1;
                continue;
            }

            let total = 0;
            for (let a = 0; a < masks; a += 1) {
                for (let b = 0; b < masks; b += 1) {
                    const weight = ways[a * masks + b] ?? 0;
                    if (weight === 0) continue;
                    if (c >= 1 && !validateColumn(c - 1, a, b, mask)) continue;
                    nextWays[b * masks + mask] = (nextWays[b * masks + mask] ?? 0) + weight;
                    total += weight;
                }
            }

            yield {
                stepNumber: step,
                entities: makeBoard(board, rows, cols, c, mask),
                edges: [],
                description:
                    c === 0
                        ? `No finished column yet; mask ${mask} opens the frontier.`
                        : `Check every number in column ${c - 1} against the three masks.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { column: c, mask },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeBoard(board, rows, cols, c, mask),
                edges: [],
                description: `Mask ${mask} collects ${total} compatible way(s).`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { column: c, mask, ways: total },
            };
            step += 1;
        }

        ways = nextWays;
        yield {
            stepNumber: step,
            entities: makeBoard(board, rows, cols, Math.min(c + 1, cols - 1), 0, "idle"),
            edges: [],
            description: `Shift the frontier: column ${c} becomes the middle mask for the next round.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { column: c },
        };
        step += 1;
    }

    let count = 0;
    for (let a = 0; a < masks; a += 1) {
        for (let b = 0; b < masks; b += 1) {
            const weight = ways[a * masks + b] ?? 0;
            if (weight === 0) continue;
            if (validateColumn(cols - 1, a, b, 0)) count += weight;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBoard(board, rows, cols, cols - 1, 0, "sorted"),
        edges: [],
        description: `Total consistent mine placements = ${count}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { count },
    };
}

const module: AlgorithmModule = {
    id: "minesweeper-frontier-dp",
    name: "Minesweeper Frontier DP",
    category: "dynamic-programming",
    complexity: { time: "O(cols\u00b72^(3\u00b7rows))", space: "O(2^(2\u00b7rows))" },
    defaultInput: {
        board: [
            [".", "1", ".", "."],
            [".", "2", ".", "."],
            [".", "1", ".", "."],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the revealed numbers and mark the hidden cells",
        "process columns left to right keeping the last two mine masks",
        "for each candidate mine mask of the next column",
        "skip a mask that puts a mine under a revealed number",
        "check every number in the finished column against its eight neighbors",
        "add the ways of each compatible previous state",
        "carry the two most recent masks forward and drop the oldest",
        "done: total ways = sum over final states after checking the last column",
    ],
    education: {
        intuition:
            "Each revealed number is a local constraint on its eight neighbors. Sweeping column by column means that once the next column's mines are chosen, the numbers in the finished column can never be affected again, so their verdict can be committed. The only memory needed is the two most recent column masks, which is exactly the frontier of unresolved constraints.",
        invariants: [
            "Every state (a, b) counts placements for the processed columns whose finished clues are all satisfied.",
            "A revealed cell is never assigned a mine.",
            "Hidden cells that touch no clue are unconstrained and each doubles the total.",
        ],
        correctness:
            "A placement consistent with the board assigns one mask to every column, and each prefix is a path through the DP. Conversely every DP path satisfies all committed clues, and the final check covers the last column, so the summed weight equals the number of consistent placements. Weights add because paths with different histories are disjoint assignments.",
        complexityRationale:
            "The state is a pair of row masks, giving 2^(2 rows) states. Each column tries 2^rows next masks for each state, so a column costs O(2^(3 rows)) and all columns cost O(cols 2^(3 rows)). Masks are small because a column has at most four cells in the default board.",
        uses: [
            "Counting consistent boards in Minesweeper solvers",
            "Constraint counting for local-neighborhood puzzles",
            "Teaching frontier or profile dynamic programming",
        ],
        references: [
            "Kaye, Minesweeper is NP-complete, Mathematical Intelligencer, 2000",
            "Becerra, A Minesweeper Solver, 2015",
        ],
        workedExample:
            "On the default board the middle clue 2 sees six hidden cells, so it needs exactly two mines among them. The neighboring clues 1 each see four of those cells and need exactly one mine. The DP multiplies out the compatible column masks and reports the total.",
    },
};

export default module;
