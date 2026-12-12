/**
 * othello-reversi.ts - Othello (Reversi) with a Greedy Player
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Othello is played on an eight-by-eight board with two-sided discs. A move
 * places a disc on an empty square and flips every opponent disc that is
 * bracketed by the new disc and another disc of the mover's color along one of
 * the eight directions. A player with no legal move passes; when both players
 * pass the board is final and the larger disc count wins. This module replays
 * a full game in which each side greedily takes the move that flips the most
 * discs, which makes the whole game deterministic and easy to inspect.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * d^2) for m moves on a d-by-d board
 *   Space: O(d^2) for the board plus O(m) for the displayed log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per square.
 *   - Black discs are blue, white discs gray, legal moves yellow, and the most
 *     recent flips pink.
 *   - Metadata reports the board array, disc counts, turn, and pass count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 8;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;
const DIRECTIONS: Array<[number, number]> = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1],
];

interface Move {
    index: number;
    flips: number[];
}

/** The standard opening position: white at (3,3) and (4,4), black at (3,4) and (4,3). */
function initialBoard(): number[] {
    const board = new Array<number>(SIZE * SIZE).fill(EMPTY);
    board[3 * SIZE + 3] = WHITE;
    board[3 * SIZE + 4] = BLACK;
    board[4 * SIZE + 3] = BLACK;
    board[4 * SIZE + 4] = WHITE;
    return board;
}

/** Every opponent disc bracketed by the player's disc in all eight directions. */
function flipsFor(board: number[], player: number, index: number): number[] {
    if (board[index] !== EMPTY) return [];
    const opponent = player === BLACK ? WHITE : BLACK;
    const flips: number[] = [];
    const row = Math.floor(index / SIZE);
    const col = index % SIZE;
    for (const [dr, dc] of DIRECTIONS) {
        const line: number[] = [];
        let r = row + dr;
        let c = col + dc;
        while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === opponent) {
            line.push(r * SIZE + c);
            r += dr;
            c += dc;
        }
        if (
            line.length > 0 &&
            r >= 0 &&
            r < SIZE &&
            c >= 0 &&
            c < SIZE &&
            board[r * SIZE + c] === player
        ) {
            flips.push(...line);
        }
    }
    return flips;
}

/** All legal moves for a player, in row-major order. */
function legalMoves(board: number[], player: number): Move[] {
    const moves: Move[] = [];
    for (let index = 0; index < board.length; index += 1) {
        const flips = flipsFor(board, player, index);
        if (flips.length > 0) moves.push({ index, flips });
    }
    return moves;
}

/** The greedy choice: most flips, ties broken by the lowest index. */
function chooseMove(moves: Move[]): Move {
    let best = moves[0]!;
    for (const move of moves) {
        if (move.flips.length > best.flips.length) best = move;
    }
    return best;
}

/** Board cells with discs, legal moves, and recent flips colored. */
function makeCells(
    board: number[],
    legal: Set<number>,
    chosen: number,
    flipped: Set<number>,
): VisualEntity[] {
    return board.map((disc, index) => {
        let state: EntityState = "idle";
        let label = "";
        if (disc === BLACK) {
            state = "sorted";
            label = "B";
        } else if (disc === WHITE) {
            state = "visited";
            label = "W";
        }
        if (legal.has(index)) {
            state = "comparing";
            label = "*";
        }
        if (index === chosen) {
            state = "active";
            label = disc === WHITE ? "W" : "B";
        }
        if (flipped.has(index)) {
            state = "highlight";
            label = disc === WHITE ? "W" : "B";
        }
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label,
            value: disc,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor(index / SIZE), col: index % SIZE, disc, index },
        };
    });
}

/** Disc counts for both colors. */
function counts(board: number[]): { black: number; white: number; empty: number } {
    let black = 0;
    let white = 0;
    let empty = 0;
    for (const disc of board) {
        if (disc === BLACK) black += 1;
        else if (disc === WHITE) white += 1;
        else empty += 1;
    }
    return { black, white, empty };
}

/** The Othello generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { board?: number[]; player?: number } | null) ?? {};
    const board =
        Array.isArray(task.board) && task.board.length === SIZE * SIZE
            ? task.board.map((disc) => (disc === BLACK || disc === WHITE ? disc : EMPTY))
            : initialBoard();
    let player = task.player === WHITE ? WHITE : BLACK;
    let passes = 0;
    let moveNumber = 0;

    const metaFor = (phase: string, move: number, flips: number[]) => {
        const tally = counts(board);
        return {
            phase,
            board: [...board],
            turn: player,
            black: tally.black,
            white: tally.white,
            empty: tally.empty,
            move,
            flips,
            passes,
            moveNumber,
            legalCount: legalMoves(board, player).length,
        };
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(board, new Set(), -1, new Set()),
        edges: [],
        description: `Opening position: ${counts(board).black} black and ${counts(board).white} white discs; ${player === BLACK ? "black" : "white"} moves first.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: metaFor("init", -1, []),
    };
    step += 1;

    while (true) {
        const moves = legalMoves(board, player);
        if (moves.length === 0) {
            const other = player === BLACK ? WHITE : BLACK;
            const otherMoves = legalMoves(board, other);
            if (otherMoves.length === 0) {
                yield {
                    stepNumber: step,
                    entities: makeCells(board, new Set(), -1, new Set()),
                    edges: [],
                    description: "Both players have no legal move, so the board is final.",
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: metaFor("final", -1, []),
                };
                step += 1;
                break;
            }
            passes += 1;
            yield {
                stepNumber: step,
                entities: makeCells(board, new Set(), -1, new Set()),
                edges: [],
                description: `${player === BLACK ? "Black" : "White"} has no legal move and passes.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: metaFor("pass", -1, []),
            };
            step += 1;
            player = other;
            continue;
        }

        const legal = new Set(moves.map((move) => move.index));
        yield {
            stepNumber: step,
            entities: makeCells(board, legal, -1, new Set()),
            edges: [],
            description: `${moves.length} legal move(s) for ${player === BLACK ? "black" : "white"}: ${moves.map((move) => move.index).join(", ")}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: metaFor("legal", -1, []),
        };
        step += 1;

        const chosen = chooseMove(moves);
        yield {
            stepNumber: step,
            entities: makeCells(board, legal, chosen.index, new Set()),
            edges: [],
            description: `Greedy choice: square ${chosen.index} flips ${chosen.flips.length} disc(s).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: metaFor("choose", chosen.index, chosen.flips),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(board, new Set(), chosen.index, new Set()),
            edges: [],
            description: `Placing a ${player === BLACK ? "black" : "white"} disc at square ${chosen.index} and scanning all eight directions.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: metaFor("place", chosen.index, chosen.flips),
        };
        step += 1;

        board[chosen.index] = player;
        for (const index of chosen.flips) board[index] = player;
        moveNumber += 1;
        const flipped = new Set(chosen.flips);
        yield {
            stepNumber: step,
            entities: makeCells(board, new Set(), chosen.index, flipped),
            edges: [],
            description: `Flipped ${chosen.flips.length} disc(s); the board now has ${counts(board).black} black and ${counts(board).white} white.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: metaFor("flip", chosen.index, chosen.flips),
        };
        step += 1;

        player = player === BLACK ? WHITE : BLACK;
    }

    const tally = counts(board);
    const winner =
        tally.black > tally.white ? "Black" : tally.white > tally.black ? "White" : "Tie";
    yield {
        stepNumber: step,
        entities: makeCells(board, new Set(), -1, new Set()),
        edges: [],
        description: `Done after ${moveNumber} move(s) and ${passes} pass(es): black ${tally.black}, white ${tally.white}, winner ${winner}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...metaFor("done", -1, []), winner },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A disc only survives if it is anchored to another disc of its color across a line of opponents. Placing one disc can therefore flip a whole fan of discs in several directions at once, and the disc count swings quickly. Forcing the greedy player to take the biggest immediate flip makes the game deterministic while still exercising every rule.",
        invariants: [
            "Every flipped disc lies on a line between the new disc and an existing disc of the mover's color.",
            "The disc count changes by exactly one plus the number of flips, so the board never loses discs.",
            "A pass happens only when the player to move has no legal square.",
        ],
        correctness:
            "For a candidate square the scan walks each of the eight rays while it sees opponent discs. It accepts the ray only if it ends at an own disc inside the board, and in that case every opponent disc on the ray is bracketed and must flip. Applying exactly those flips is the official rule. Since each move fills one empty square and flips only discs, the number of occupied squares grows by one per move, so the game must terminate; when neither player has a move the final counts decide the result.",
        complexityRationale:
            "Testing one square scans eight rays of at most d squares, so listing all legal moves on a d-by-d board is O(d^2). Over m moves the total is O(m * d^2), and the board plus the frame log dominates the space.",
        uses: [
            "Teaching game rules, move generation, and greedy play",
            "A testbed for minimax, alpha-beta, and Monte Carlo tree search",
            "Demonstrating pass handling in turn-based games",
        ],
        references: [
            "Rosenstiehl, Reversi, in Winning Ways for Your Mathematical Plays, 1982",
            "Wikipedia, Reversi",
        ],
        workedExample:
            "From the standard opening, black at (3,4) can play (2,4), (4,4), (4,2), or (2,2)? Not all of those are legal, which is the point: the scan only accepts a ray that ends at a black disc. The greedy player takes whichever legal square flips the most discs, and the board is then updated before white moves.",
    },
    id: "othello-reversi",
    name: "Othello (Reversi)",
    category: "game",
    complexity: { time: "O(m * d^2)", space: "O(d^2 + m)" },
    defaultInput: {},
    visualType: "grid",
    run,
    pseudocode: [
        "place the four starting discs and give the move to black",
        "list every empty square that brackets opponent discs",
        "if there are moves, choose the one that flips the most",
        "place the disc and scan the eight directions",
        "flip every bracketed opponent disc",
        "if the player to move has no move, pass; if both pass, the board is final",
        "count the discs; done: declare the winner",
    ],
};

export default module;
