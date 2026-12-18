/**
 * peg-solitaire.ts - Triangle Peg Solitaire (Depth-First Search)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The board is the fifteen-hole triangle. A move jumps one peg over an
 * adjacent peg into an empty hole, removing the jumped peg. The goal is to
 * finish with a single peg. This module runs a depth-first search with
 * memoization, showing the board after every jump and every backtrack, and
 * stops at the first solution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states · moves per state) with memoization over 2^15 boards
 *   Space: O(states) for the memo plus O(depth) for the search stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each hole is a cell: a peg is green, an empty hole is dim.
 *   - The landing hole of the latest jump is yellow; undone pegs are red.
 *   - The metadata reports the peg count, the depth, and the jump count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ROWS = 5;

interface Hole {
    row: number;
    col: number;
}

const HOLES: Hole[] = [];
for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col <= row; col += 1) {
        HOLES.push({ row, col });
    }
}

const INDEX = new Map<string, number>(
    HOLES.map((hole, index) => [`${hole.row},${hole.col}`, index]),
);
const DIRECTIONS: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
];

function holeIndex(row: number, col: number): number | undefined {
    return INDEX.get(`${row},${col}`);
}

function pegCount(board: number): number {
    let bits = board;
    let count = 0;
    while (bits > 0) {
        count += bits & 1;
        bits >>>= 1;
    }
    return count;
}

/** Board cells with the given hole states. */
function makeCells(board: number, highlight: Map<number, EntityState>): VisualEntity[] {
    return HOLES.map((hole, index) => {
        const occupied = ((board >> index) & 1) === 1;
        const state = highlight.get(index) ?? (occupied ? "sorted" : "unvisited");
        return {
            id: `cell-${hole.row}-${hole.col}`,
            type: "cell",
            label: occupied ? "●" : "",
            value: occupied ? 1 : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: hole.row, col: hole.col, index },
        };
    });
}

interface SearchStats {
    step: number;
    jumps: number;
    explored: number;
}

/** The peg solitaire generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { empty?: [number, number] } | null) ?? {};
    const empty = Array.isArray(task.empty) ? task.empty : [0, 0];
    const emptyIndex = holeIndex(Number(empty[0] ?? 0), Number(empty[1] ?? 0)) ?? 0;

    let start = 0;
    HOLES.forEach((_, index) => {
        if (index !== emptyIndex) start |= 1 << index;
    });

    const memo = new Set<number>();
    let solvedBoard: number | null = null;
    const stats: SearchStats = { step: 0, jumps: 0, explored: 0 };

    function* search(board: number, depth: number): Generator<VisualFrame, boolean, unknown> {
        stats.explored += 1;
        if (pegCount(board) === 1) {
            solvedBoard = board;
            yield {
                stepNumber: stats.step,
                entities: makeCells(board, new Map()),
                edges: [],
                description: `One peg remains after ${stats.jumps} jump(s): the puzzle is solved.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: {
                    depth,
                    pegs: 1,
                    jumps: stats.jumps,
                    explored: stats.explored,
                    solved: true,
                },
            };
            stats.step += 1;
            return true;
        }
        if (memo.has(board)) {
            yield {
                stepNumber: stats.step,
                entities: makeCells(board, new Map()),
                edges: [],
                description: `This board was already proven unsolvable, so the search skips it.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: {
                    depth,
                    pegs: pegCount(board),
                    jumps: stats.jumps,
                    explored: stats.explored,
                },
            };
            stats.step += 1;
            return false;
        }

        for (const hole of HOLES) {
            const from = holeIndex(hole.row, hole.col);
            if (from === undefined || ((board >> from) & 1) === 0) continue;
            for (const [dr, dc] of DIRECTIONS) {
                const over = holeIndex(hole.row + dr, hole.col + dc);
                const to = holeIndex(hole.row + 2 * dr, hole.col + 2 * dc);
                if (over === undefined || to === undefined) continue;
                if (((board >> over) & 1) === 0 || ((board >> to) & 1) === 1) continue;

                const next = (board & ~(1 << from) & ~(1 << over)) | (1 << to);
                stats.jumps += 1;
                const highlight = new Map<number, EntityState>([[to, "active"]]);
                yield {
                    stepNumber: stats.step,
                    entities: makeCells(next, highlight),
                    edges: [],
                    description: `Jump (${hole.row},${hole.col}) over (${hole.row + dr},${hole.col + dc}) into (${hole.row + 2 * dr},${hole.col + 2 * dc}); ${pegCount(next)} pegs remain.`,
                    codeLineNumber: 1,
                    layout: "grid",
                    meta: {
                        depth,
                        from,
                        over,
                        to,
                        pegs: pegCount(next),
                        jumps: stats.jumps,
                        explored: stats.explored,
                    },
                };
                stats.step += 1;

                const solved = yield* search(next, depth + 1);
                if (solved) {
                    // Keep the successful path on the board.
                    return true;
                }

                const undoHighlight = new Map<number, EntityState>([
                    [from, "swapped"],
                    [over, "swapped"],
                ]);
                yield {
                    stepNumber: stats.step,
                    entities: makeCells(board, undoHighlight),
                    edges: [],
                    description: `The branch failed, so undo the jump and restore ${pegCount(board)} pegs.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: {
                        depth,
                        from,
                        over,
                        to,
                        pegs: pegCount(board),
                        jumps: stats.jumps,
                        explored: stats.explored,
                    },
                };
                stats.step += 1;
            }
        }
        memo.add(board);
        return false;
    }

    yield {
        stepNumber: 0,
        entities: makeCells(start, new Map()),
        edges: [],
        description: `Place a peg on every hole except (${empty[0]}, ${empty[1]}): ${pegCount(start)} pegs on the triangle.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { depth: 0, pegs: pegCount(start), jumps: 0, explored: 0 },
    };
    stats.step = 1;

    const solved = yield* search(start, 0);

    yield {
        stepNumber: stats.step,
        entities: makeCells(solvedBoard ?? start, new Map()),
        edges: [],
        description: `Done: ${solved ? "a solution was found" : "no solution exists from this start"} after ${stats.jumps} jumps and ${stats.explored} explored boards.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            pegs: solvedBoard === null ? pegCount(start) : 1,
            jumps: stats.jumps,
            explored: stats.explored,
            solved,
        },
    };
}

/** The peg solitaire module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Each jump removes exactly one peg, so the peg count falls by one every move and a solution from fourteen pegs has exactly thirteen jumps. Depth-first search tries jumps in a fixed order and backtracks as soon as a branch cannot finish. Memoizing boards that already failed prevents the search from redoing the same position reached by a different order of moves.",
        invariants: [
            "Every jump removes exactly one peg, so the count decreases by one per move.",
            "The memoized set only holds boards from which no single-peg finish is reachable.",
            "Undoing a jump restores the exact previous board.",
        ],
        correctness:
            "The search enumerates every legal jump from a board and recurses. A board with one peg is a solution. A board is marked unsolvable only after every jump from it has failed, and because the reachable future depends only on the board, memoizing it is sound. Therefore the first board reported as solved is reachable by a sequence of legal jumps, and a reported failure means no sequence exists.",
        complexityRationale:
            "There are at most 2^15 boards, each with at most a few dozen legal jumps, so memoized search visits O(2^15) boards in the worst case with O(2^15) memo space and O(depth) stack space.",
        uses: [
            "Teaching backtracking and memoization on a small state space",
            "Puzzle solving with bitmask state",
            "Illustrating the difference between search and game theory",
        ],
        references: [
            "Beasley, The Ins and Outs of Peg Solitaire, 1985",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
        ],
        workedExample:
            "Starting from the top hole empty, the first jump moves the peg at (2,0) over (1,0) into (0,0). The search eventually finds a thirteen-jump solution, since each jump removes one of the fourteen pegs. A board reached twice by different move orders is expanded only once because the first visit already marked it unsolvable.",
    },
    id: "peg-solitaire",
    name: "Triangle Peg Solitaire",
    category: "game",
    complexity: { time: "O(2^15 · moves)", space: "O(2^15)" },
    defaultInput: { empty: [0, 0] },
    visualType: "grid",
    run,
    pseudocode: [
        "place a peg on every hole except the starting empty hole",
        "make a jump and recurse into the new board",
        "if one peg remains, stop and keep the path",
        "if the branch fails, undo the jump",
        "skip boards already proven unsolvable (memo)",
        "done: report the remaining peg and the jump count",
    ],
};

export default module;
