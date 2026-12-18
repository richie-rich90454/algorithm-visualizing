/**
 * amazons.ts - The Game of the Amazons (One-Ply Territory Search)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players move queens ("amazons") on a grid. A turn slides one amazon like
 * a queen, then shoots an arrow from its landing square, also like a queen; the
 * arrow's square becomes blocked forever. The player who can still move when
 * the other cannot wins, and in practice territory decides the game. This
 * module enumerates the legal moves for the side to move, evaluates each by the
 * territory it leaves, and plays the best one. The move list is capped for the
 * visualization.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(candidates * cells) for generation plus evaluation
 *   Space: O(cells) for the board
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per board square: W and B are amazons, # is blocked.
 *   - The moved amazon is yellow and the shot square turns red then blocked.
 *   - Each frame reports the candidate's score and the best so far.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const EMPTY = 0;
const BLOCKED = 1;
const WHITE = 2;
const BLACK = 3;

const DIRECTIONS: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
];

interface Move {
    from: number;
    to: number;
    shot: number;
}

function other(player: number): number {
    return player === WHITE ? BLACK : WHITE;
}

function inside(size: number, row: number, col: number): boolean {
    return row >= 0 && row < size && col >= 0 && col < size;
}

function territory(board: number[], size: number, player: number): number {
    const seen = new Set<number>();
    for (let index = 0; index < board.length; index += 1) {
        if (board[index] !== player) continue;
        const row = Math.floor(index / size);
        const col = index % size;
        for (const [dr, dc] of DIRECTIONS) {
            let r = row + dr;
            let c = col + dc;
            while (inside(size, r, c) && board[r * size + c] === EMPTY) {
                seen.add(r * size + c);
                r += dr;
                c += dc;
            }
        }
    }
    return seen.size;
}

function generateMoves(
    board: number[],
    size: number,
    player: number,
    limit: number,
): { moves: Move[]; total: number } {
    const moves: Move[] = [];
    let total = 0;
    for (let from = 0; from < board.length; from += 1) {
        if (board[from] !== player) continue;
        const row = Math.floor(from / size);
        const col = from % size;
        for (const [dr, dc] of DIRECTIONS) {
            let r = row + dr;
            let c = col + dc;
            while (inside(size, r, c) && board[r * size + c] === EMPTY) {
                const to = r * size + c;
                board[from] = EMPTY;
                board[to] = player;
                for (const [ar, ac] of DIRECTIONS) {
                    let sr = r + ar;
                    let sc = c + ac;
                    while (inside(size, sr, sc) && board[sr * size + sc] === EMPTY) {
                        total += 1;
                        if (moves.length < limit) moves.push({ from, to, shot: sr * size + sc });
                        sr += ar;
                        sc += ac;
                    }
                }
                board[to] = EMPTY;
                board[from] = player;
                r += dr;
                c += dc;
            }
        }
    }
    return { moves, total };
}

function makeCells(
    board: number[],
    size: number,
    highlight: Set<number>,
    state: EntityState,
): VisualEntity[] {
    return board.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: value === WHITE ? "W" : value === BLACK ? "B" : value === BLOCKED ? "#" : "",
        value,
        state: highlight.has(index) ? state : value === BLOCKED ? "visited" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            row: Math.floor(index / size),
            col: index % size,
            kind:
                value === WHITE
                    ? "white"
                    : value === BLACK
                      ? "black"
                      : value === BLOCKED
                        ? "blocked"
                        : "empty",
        },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { size?: number; maxCandidates?: number } | null) ?? {};
    const size = Math.min(6, Math.max(3, Math.floor(task.size ?? 5)));
    const maxCandidates = Math.min(40, Math.max(4, Math.floor(task.maxCandidates ?? 18)));
    const board = new Array<number>(size * size).fill(EMPTY);
    board[0] = WHITE;
    board[size - 1] = WHITE;
    board[(size - 1) * size] = BLACK;
    board[size * size - 1] = BLACK;
    if (size >= 5) board[Math.floor(size / 2) * size + Math.floor(size / 2)] = BLOCKED;

    const player = WHITE;
    const { moves, total } = generateMoves(board, size, player, maxCandidates);
    let step = 0;
    let bestScore = Number.NEGATIVE_INFINITY;
    let bestMove: Move | null = null;
    let evaluated = 0;

    const frame = (
        line: number,
        description: string,
        highlight: Set<number>,
        state: EntityState,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(board, size, highlight, state),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            ...meta,
            whiteTerritory: territory(board, size, WHITE),
            blackTerritory: territory(board, size, BLACK),
            bestScore: Number.isFinite(bestScore) ? bestScore : -999,
            evaluated,
            totalMoves: total,
        },
    });

    yield frame(
        0,
        `${size} by ${size} Amazons board; white moves first with ${total} legal move(s) available.`,
        new Set(),
        "idle",
        {
            phase: "init",
        },
    );

    const sample = moves[0];
    if (sample) {
        yield frame(
            1,
            "Enumerate the moves of every white amazon in a fixed order.",
            new Set(),
            "idle",
            {
                phase: "enumerate",
                candidates: moves.length,
            },
        );
        yield frame(
            2,
            `From amazon ${sample.from}, the first queen move is ${sample.to}.`,
            new Set([sample.from, sample.to]),
            "comparing",
            {
                phase: "move-generation",
            },
        );
        yield frame(
            3,
            `From ${sample.to}, the first arrow shot is ${sample.shot}.`,
            new Set([sample.to, sample.shot]),
            "comparing",
            {
                phase: "shot-generation",
            },
        );
    }

    for (const move of moves) {
        const from = move.from;
        const to = move.to;
        const shot = move.shot;
        board[from] = EMPTY;
        board[to] = player;
        board[shot] = BLOCKED;

        yield frame(
            4,
            `Candidate ${evaluated + 1}: amazon ${from} moves to ${to} and the arrow lands on ${shot}.`,
            new Set([to, shot]),
            "comparing",
            {
                phase: "apply",
                from,
                to,
                shot,
                bestMove: bestMove ? `${bestMove.from}->${bestMove.to} shot ${bestMove.shot}` : "-",
            },
        );

        const score = territory(board, size, player) - territory(board, size, other(player));
        evaluated += 1;
        yield frame(
            5,
            `Score candidate ${evaluated}: white can reach ${territory(board, size, player)} squares and black ${territory(board, size, other(player))}, for ${score}.`,
            new Set([to, shot]),
            "comparing",
            {
                phase: "score",
                from,
                to,
                shot,
                score,
                bestMove: bestMove ? `${bestMove.from}->${bestMove.to} shot ${bestMove.shot}` : "-",
            },
        );

        if (score > bestScore) {
            bestScore = score;
            bestMove = { ...move };
            yield frame(
                6,
                `New best: score ${score} beats the previous best, so keep this move.`,
                new Set([to, shot]),
                "sorted",
                {
                    phase: "best",
                    score,
                    bestMove: `${from}->${to} shot ${shot}`,
                },
            );
        }

        board[shot] = EMPTY;
        board[to] = EMPTY;
        board[from] = player;
        yield frame(
            7,
            `Undo candidate ${evaluated} and restore the board for the next one.`,
            new Set([from]),
            "idle",
            {
                phase: "undo",
                score,
            },
        );
    }

    if (bestMove) {
        board[bestMove.from] = EMPTY;
        board[bestMove.to] = player;
        board[bestMove.shot] = BLOCKED;
        yield frame(
            8,
            `Play the best move ${bestMove.from}->${bestMove.to} with arrow at ${bestMove.shot}; final score ${bestScore}.`,
            new Set([bestMove.to, bestMove.shot]),
            "sorted",
            {
                phase: "done",
                bestMove: `${bestMove.from}->${bestMove.to} shot ${bestMove.shot}`,
                score: bestScore,
            },
        );
    } else {
        yield frame(8, "No legal moves remain, so the side to move loses.", new Set(), "error", {
            phase: "done",
            pass: true,
        });
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An amazon is a queen that also fires a blocker after it moves. Every shot permanently removes a square, so the board slowly fragments into regions, and a player who controls more of those regions can keep moving longer. Choosing a move means comparing how much open space each side can still reach after the shot.",
        invariants: [
            "Exactly four amazons are on the board, two per side.",
            "Blocked squares never become empty again.",
            "An amazon and an arrow only travel through empty squares in queen lines.",
            "The chosen move has the highest evaluated territory score for the side to move.",
        ],
        correctness:
            "Move generation applies the queen rule to the amazon and then to the arrow from its landing square, with the source square already empty, which matches the official rules. The evaluation counts distinct empty squares reachable by queen moves from each side's amazons, so it measures the space each side controls. Because every generated candidate is scored and the strict maximum is kept, the played move is optimal among the evaluated candidates, and undo restores the board exactly, as the companion test checks frame by frame.",
        complexityRationale:
            "Generating a move scans queen rays for the amazon and again for the arrow, which is O(cells) per amazon in the worst case. Evaluating territory is a ray scan from every amazon, also O(cells). With a candidate cap the displayed work is O(candidates times cells), and the board itself is O(cells).",
        uses: [
            "A benchmark for game-tree search and evaluation functions",
            "Teaching move generation on a grid with irreversible moves",
            "A model of territory control in combinatorial games",
        ],
        references: [
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, adversarial search",
            "Wikipedia, Game of the Amazons",
        ],
        workedExample:
            "On a 5 by 5 board with amazons in the four corners and the center blocked, white first slides a corner amazon two squares and shoots, closing off a region. The territory count after the shot is compared with every other candidate, and the move that maximizes white reach minus black reach is played.",
    },
    id: "amazons",
    name: "Game of the Amazons (Territory Search)",
    category: "game",
    complexity: { time: "O(candidates * cells)", space: "O(cells)" },
    defaultInput: { size: 5, maxCandidates: 18 },
    visualType: "grid",
    run,
    pseudocode: [
        "place the amazons and the blocked squares on the board",
        "for the player to move enumerate each amazon",
        "enumerate every queen move from that amazon to an empty square",
        "from the destination enumerate every queen shot to an empty square",
        "apply the move and mark the shot square blocked",
        "score the position by the territory each side can reach",
        "keep the move only if its score beats the best found so far",
        "undo the move and continue with the next candidate",
        "play the best move and report the board",
    ],
};

export default module;
