/**
 * connect-four.ts - Connect Four with Alpha-Beta Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Connect Four is a two-player game on a grid where disks fall to the lowest
 * empty slot of a column. The first player to line up four disks horizontally,
 * vertically, or diagonally wins. This module plays from a given position with
 * a depth-limited negamax search. At the root it scores every legal column with
 * a full window, so each reported score is exact, and alpha-beta pruning is used
 * inside each subtree. Winning moves score 1000, losses score -1000, and an
 * unresolved search or a full board scores zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(cols^depth) in the worst case, much less with pruning
 *   Space: O(rows * cols + depth) for the board and the recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per board slot, drawn with the bottom row at the bottom.
 *   - The disk just dropped is yellow; disks already on the board are green.
 *   - Each frame reports one column's score or the final choice.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ConnectInput {
    rows?: number;
    cols?: number;
    moves?: number[];
    depth?: number;
}

const DIRECTIONS: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
];

function other(player: string): string {
    return player === "R" ? "Y" : "R";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConnectInput | null) ?? {};
    const rows = Math.max(4, Math.min(7, Math.floor(task.rows ?? 5)));
    const cols = Math.max(4, Math.min(8, Math.floor(task.cols ?? 6)));
    const depth = Math.max(1, Math.min(6, Math.floor(task.depth ?? 4)));
    const columns: string[][] = Array.from({ length: cols }, () => []);
    const initialMoves = Array.isArray(task.moves)
        ? task.moves.slice(0, rows * cols)
        : [0, 1, 0, 1, 0, 1];
    let applied = 0;
    for (let i = 0; i < initialMoves.length; i += 1) {
        const col = Math.floor(Number(initialMoves[i]));
        if (col >= 0 && col < cols && (columns[col]?.length ?? 0) < rows) {
            columns[col]!.push(applied % 2 === 0 ? "R" : "Y");
            applied += 1;
        }
    }
    const player = applied % 2 === 0 ? "R" : "Y";
    let step = 0;
    let dropped: { col: number; level: number } | null = null;

    const wins = (col: number, level: number, who: string): boolean => {
        for (const [dc, dr] of DIRECTIONS) {
            let count = 1;
            for (const sign of [-1, 1]) {
                let c = col + dc * sign;
                let r = level + dr * sign;
                while (c >= 0 && c < cols && r >= 0 && r < rows && columns[c]?.[r] === who) {
                    count += 1;
                    c += dc * sign;
                    r += dr * sign;
                }
            }
            if (count >= 4) return true;
        }
        return false;
    };

    const drop = (col: number, who: string): number => {
        const level = columns[col]!.length;
        columns[col]!.push(who);
        return level;
    };

    const undo = (col: number): void => {
        columns[col]!.pop();
    };

    function negamax(remaining: number, who: string, alpha: number, beta: number): number {
        if (remaining === 0) return 0;
        let best = -1000;
        let any = false;
        for (let col = 0; col < cols; col += 1) {
            if ((columns[col]?.length ?? 0) >= rows) continue;
            any = true;
            const level = drop(col, who);
            const score = wins(col, level, who)
                ? 1000
                : -negamax(remaining - 1, other(who), -beta, -alpha);
            undo(col);
            best = Math.max(best, score);
            alpha = Math.max(alpha, score);
            if (alpha >= beta) break;
        }
        return any ? best : 0;
    }

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let col = 0; col < cols; col += 1) {
            for (let level = 0; level < rows; level += 1) {
                const disk = columns[col]?.[level] ?? "";
                const isNew = dropped !== null && dropped.col === col && dropped.level === level;
                const state: EntityState = isNew ? "comparing" : disk === "" ? "idle" : "sorted";
                out.push({
                    id: `cell-${col}-${level}`,
                    type: "cell",
                    label: disk,
                    value: disk,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: rows - 1 - level, col, level, player: disk },
                });
            }
        }
        return out;
    };

    const scores: Array<number | null> = new Array<number | null>(cols).fill(null);
    const meta = (
        phase: string,
        column: number,
        bestColumn: number,
        bestScore: number,
        done: boolean,
    ) => ({
        rows,
        cols,
        depth,
        phase,
        column,
        heights: columns.map((columnDisks) => columnDisks.length),
        scores: scores.map((score) => score ?? -9999),
        bestColumn,
        bestScore,
        player,
        done,
    });

    let bestColumn = -1;
    let bestScore = -1000;

    yield {
        stepNumber: step++,
        entities: entities(),
        edges: [],
        description: `Connect Four on ${rows} by ${cols}; ${player} moves next with a search depth of ${depth}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("init", -1, bestColumn, bestScore, false),
    };

    for (let col = 0; col < cols; col += 1) {
        if ((columns[col]?.length ?? 0) >= rows) {
            scores[col] = -9999;
            continue;
        }
        yield {
            stepNumber: step++,
            entities: entities(),
            edges: [],
            description: `Trying column ${col}: drop a ${player} disk and evaluate the position.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta("try", col, bestColumn, bestScore, false),
        };
        const level = drop(col, player);
        dropped = { col, level };
        let score: number;
        if (wins(col, level, player)) {
            score = 1000;
            yield {
                stepNumber: step++,
                entities: entities(),
                edges: [],
                description: `Column ${col} completes four in a row, an immediate win scored 1000.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta("win", col, bestColumn, bestScore, false),
            };
        } else {
            score = -negamax(depth - 1, other(player), -Infinity, Infinity);
            yield {
                stepNumber: step++,
                entities: entities(),
                edges: [],
                description: `Column ${col} does not win at once; the opponent's best reply gives score ${score}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta("search", col, bestColumn, bestScore, false),
            };
        }
        undo(col);
        dropped = null;
        scores[col] = score;
        if (bestColumn === -1 || score > bestScore) {
            bestScore = score;
            bestColumn = col;
        } else {
            yield {
                stepNumber: step++,
                entities: entities(),
                edges: [],
                description: `Column ${col} scores ${score}, which does not beat the best ${bestScore}, so it is discarded.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta("discard", col, bestColumn, bestScore, false),
            };
        }
    }

    yield {
        stepNumber: step++,
        entities: entities(),
        edges: [],
        description:
            bestColumn >= 0
                ? `Play column ${bestColumn}, the highest-scoring move with score ${bestScore}.`
                : "Every column is full, so there is no move to play.",
        codeLineNumber: 5,
        layout: "grid",
        meta: meta("choose", bestColumn, bestColumn, bestScore, false),
    };
    yield {
        stepNumber: step++,
        entities: entities(),
        edges: [],
        description:
            bestColumn >= 0
                ? `Done: ${player} chooses column ${bestColumn} after scoring all ${cols} columns.`
                : "Done: the board is full and the game is a draw.",
        codeLineNumber: 6,
        layout: "grid",
        meta: meta("done", bestColumn, bestColumn, bestScore, true),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Look one move ahead for every column, then two moves, and so on. If a column wins immediately take it; otherwise assume the opponent will answer as well as they can, and value the column by the best position you can force after that answer. Alpha-beta lets you stop examining a branch as soon as it is provably worse than one you already have.",
        invariants: [
            "Disks always rest on the lowest empty slot, so a column is a stack.",
            "A win is four equal disks in one line through the last dropped disk.",
            "The reported root score of a column is the exact negamax value at the chosen depth.",
        ],
        correctness:
            "Negamax is the standard minimax recurrence written from the mover's perspective: the value of a node is the maximum over moves of either an immediate win or the negation of the opponent's value. Alpha-beta only discards a branch when its value cannot influence the final maximum, so it returns the same value as plain minimax. Because the root evaluates each column with a fresh full window, each stored score is exact, and taking the first maximum column selects an optimal move.",
        complexityRationale:
            "Without pruning the search tree has up to cols to the depth leaves, each doing constant work plus a constant-time win check, so the worst case is exponential in depth. Alpha-beta does not change the worst case but prunes heavily when good moves are found early. The board is rows times cols and the recursion holds at most depth frames.",
        uses: [
            "Teaching adversarial search and pruning",
            "A compact testbed for move ordering and evaluation functions",
            "Benchmarking game engines before adding heuristics",
        ],
        references: [
            "Knuth and Moore, An Analysis of Alpha-Beta Pruning, 1975",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 5",
            "Allis, A Knowledge-Based Approach of Connect-Four, 1988",
        ],
        workedExample:
            "From a board with three red disks stacked in column zero and three yellow disks in column one, red can drop on column zero to make four vertically. The root loop scores that column 1000 and every other column lower, so the chosen move is column zero.",
    },
    id: "connect-four",
    name: "Connect Four (Alpha-Beta)",
    category: "game",
    complexity: { time: "O(cols^depth)", space: "O(rows * cols + depth)" },
    defaultInput: { rows: 5, cols: 6, moves: [0, 1, 0, 1, 0, 1], depth: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from the given board with the player to move",
        "for each column that still has space, drop a disk",
        "if that disk makes four in a row, score it as an immediate win",
        "otherwise search the opponent's best reply to get the column score",
        "keep the column only if its score beats the best found so far",
        "play the column with the best score",
        "done: report the chosen column (or a full board)",
    ],
};

export default module;
