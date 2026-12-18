/**
 * hex-board-game.ts - Hex
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hex is played on a rhombus of hexagonal cells. Black aims to connect the top
 * edge to the bottom edge, White aims to connect the left edge to the right
 * edge, and players alternate placing one stone on any empty cell. The game
 * cannot end in a draw: if the board is full, exactly one player has a
 * connecting chain. This module replays a scripted game, joins same-colored
 * neighbors after every move, and highlights the winning path.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) per move for flood fill on an n by n board
 *   Space: O(n^2) for the board and search queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell is one hexagon; Black stones are green, White stones are yellow.
 *   - Edges connect adjacent stones of the same color.
 *   - The winning chain is highlighted as a path in the final frames.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HexInput {
    size?: number;
    moves?: number[][];
}

const NEIGHBORS: number[][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, 1],
    [1, -1],
];

const DEFAULT_MOVES: number[][] = [
    [0, 1],
    [0, 0],
    [1, 1],
    [1, 0],
    [2, 1],
];

function inside(row: number, col: number, size: number): boolean {
    return row >= 0 && col >= 0 && row < size && col < size;
}

/** Breadth-first search from one side to the opposite side for a player. */
function winningPath(board: number[][], player: number, size: number): number[][] | null {
    const start: number[][] = [];
    const goal = (row: number, col: number): boolean =>
        player === 1 ? row === size - 1 : col === size - 1;
    for (let i = 0; i < size; i += 1) {
        if (player === 1) {
            if ((board[0]?.[i] ?? 0) === player) start.push([0, i]);
        } else if ((board[i]?.[0] ?? 0) === player) {
            start.push([i, 0]);
        }
    }
    const parent = new Map<string, string | null>();
    const queue: number[][] = [];
    for (const cell of start) {
        const key = `${cell[0]},${cell[1]}`;
        if (!parent.has(key)) {
            parent.set(key, null);
            queue.push(cell);
        }
    }
    while (queue.length > 0) {
        const [row, col] = queue.shift() as number[];
        if (goal(row, col)) {
            const path: number[][] = [];
            let key: string | null = `${row},${col}`;
            while (key !== null) {
                path.push(key.split(",").map(Number));
                key = parent.get(key) ?? null;
            }
            return path.reverse();
        }
        for (const [dr, dc] of NEIGHBORS) {
            const nr = row + (dr ?? 0);
            const nc = col + (dc ?? 0);
            if (!inside(nr, nc, size) || (board[nr]?.[nc] ?? 0) !== player) continue;
            const key = `${nr},${nc}`;
            if (parent.has(key)) continue;
            parent.set(key, `${row},${col}`);
            queue.push([nr, nc]);
        }
    }
    return null;
}

function makeCells(board: number[][], size: number, path: Set<string>): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const owner = board[row]?.[col] ?? 0;
            const key = `${row},${col}`;
            let state: EntityState = "idle";
            if (path.has(key)) state = "path";
            else if (owner === 1) state = "sorted";
            else if (owner === 2) state = "comparing";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: owner === 0 ? "" : owner === 1 ? "B" : "W",
                value: owner,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, owner, winning: path.has(key) },
            });
        }
    }
    return entities;
}

function makeEdges(board: number[][], size: number, path: Set<string>): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const owner = board[row]?.[col] ?? 0;
            if (owner === 0) continue;
            for (const [dr, dc] of NEIGHBORS) {
                const nr = row + (dr ?? 0);
                const nc = col + (dc ?? 0);
                if (!inside(nr, nc, size) || (board[nr]?.[nc] ?? 0) !== owner) continue;
                if (nr < row || (nr === row && nc < col)) continue;
                const first = `${row},${col}`;
                const second = `${nr},${nc}`;
                edges.push({
                    id: `edge-${row}-${col}-${nr}-${nc}`,
                    sourceId: `cell-${row}-${col}`,
                    targetId: `cell-${nr}-${nc}`,
                    label: "",
                    state: path.has(first) && path.has(second) ? "path" : "idle",
                    directed: false,
                });
            }
        }
    }
    return edges;
}

/** The Hex game generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HexInput | null) ?? {};
    const size = Math.max(2, Math.min(5, Math.floor(Number(task.size) || 3)));
    const rawMoves =
        Array.isArray(task.moves) && task.moves.length > 0 ? task.moves : DEFAULT_MOVES;
    const board: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    let player = 1;
    let turn = 0;
    let winner = 0;
    let path: number[][] = [];
    let step = 0;

    const metaFor = (
        phase: string,
        extra: Record<string, number | string | boolean | number[][]> = {},
    ) => ({
        phase,
        size,
        turn,
        player,
        winner,
        movesPlayed: turn,
        pathLength: path.length,
        board: board.map((row) => [...row]),
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeCells(board, size, new Set()),
        edges: makeEdges(board, size, new Set()),
        description: `Empty ${size} by ${size} Hex board; Black moves first and connects top to bottom.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: metaFor("init"),
    };
    step += 1;

    for (const move of rawMoves) {
        const row = Math.floor(Number(move?.[0]));
        const col = Math.floor(Number(move?.[1]));
        if (
            !Number.isFinite(row) ||
            !Number.isFinite(col) ||
            !inside(row, col, size) ||
            (board[row]?.[col] ?? 0) !== 0
        ) {
            continue;
        }
        const rowArray = board[row] as number[];
        rowArray[col] = player;
        turn += 1;
        const mover = player;

        yield {
            stepNumber: step,
            entities: makeCells(board, size, new Set()),
            edges: makeEdges(board, size, new Set()),
            description: `Move ${turn}: ${mover === 1 ? "Black" : "White"} places a stone at row ${row}, column ${col}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: metaFor("place", { row, col, mover }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(board, size, new Set()),
            edges: makeEdges(board, size, new Set()),
            description: `Join the new stone to its same-color neighbors.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: metaFor("join", { row, col, mover }),
        };
        step += 1;

        const blackPath = winningPath(board, 1, size);
        const whitePath = winningPath(board, 2, size);
        const found = mover === 1 ? blackPath : whitePath;
        yield {
            stepNumber: step,
            entities: makeCells(board, size, new Set()),
            edges: makeEdges(board, size, new Set()),
            description: `Check connections: Black ${blackPath ? "connects top to bottom" : "is not connected"}, White ${whitePath ? "connects left to right" : "is not connected"}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: metaFor("check", {
                row,
                col,
                blackConnected: blackPath !== null,
                whiteConnected: whitePath !== null,
            }),
        };
        step += 1;

        if (found) {
            winner = mover;
            path = found;
            const pathSet = new Set(found.map(([r, c]) => `${r},${c}`));
            yield {
                stepNumber: step,
                entities: makeCells(board, size, pathSet),
                edges: makeEdges(board, size, pathSet),
                description: `${mover === 1 ? "Black" : "White"} has a winning connection; stop the game.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: metaFor("win", {
                    row,
                    col,
                    mover,
                    blackConnected: blackPath !== null,
                    whiteConnected: whitePath !== null,
                }),
            };
            step += 1;
            break;
        }
        player = player === 1 ? 2 : 1;
    }

    const pathSet = new Set(path.map(([r, c]) => `${r},${c}`));
    yield {
        stepNumber: step,
        entities: makeCells(board, size, pathSet),
        edges: makeEdges(board, size, pathSet),
        description:
            winner === 0
                ? `Done after ${turn} move(s) with no winner yet.`
                : `Done: ${winner === 1 ? "Black" : "White"} wins with a path of ${path.length} cell(s).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: metaFor("done"),
    };
}

/** The Hex module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two players race to build a bridge across opposite sides of a rhombus, and every cell touches six neighbors. Because the two goals cross each other, they cannot both be blocked: filling the board always leaves one color connected. After every stone is placed, a flood fill from the player's starting side either reaches the far side or it does not.",
        invariants: [
            "Cells are occupied by at most one player.",
            "A player's stones are connected only through edge-adjacent cells of the same color.",
            "If one player has a winning chain the other cannot have one at the same time.",
        ],
        correctness:
            "The winning test is an exhaustive breadth-first search over same-colored cells starting from the player's home side, so it finds a connection exactly when one exists. The no-draw property follows from planar duality: a Black top-bottom chain and a White left-right chain would have to cross, which is impossible on a planar cell complex, while a completely filled board blocks every other path and therefore leaves exactly one color connected. The scripted move list is replayed in order and the generator stops at the first detected win, so the reported winner is the first player to connect.",
        complexityRationale:
            "Each check scans at most n squared cells with a queue of the same size, and there are at most n squared moves, giving O(n^4) for a full game, or O(n^2) per move. The board, queue, and edge list each take O(n^2) space.",
        uses: [
            "Teaching the strategy-stealing and no-draw arguments",
            "Benchmarking game search and proof-number solvers",
            "Demonstrating planar duality in combinatorics",
        ],
        references: [
            "Nash, handwritten note on the no-draw property of Hex, 1949",
            "Gardner, Mathematical Games column on Hex, 1957",
            "Gale, The Game of Hex and the Brouwer Fixed-Point Theorem, 1979",
        ],
        workedExample:
            "On a 3 by 3 board Black plays (0,1), White (0,0), Black (1,1), White (1,0), and Black (2,1). The Black stones form a vertical chain from row 0 to row 2, so the flood fill from the top row reaches the bottom row and Black wins on the fifth move.",
    },
    id: "hex-board-game",
    name: "Hex",
    category: "game",
    complexity: { time: "O(n^4) full game", space: "O(n^2)" },
    defaultInput: { size: 3, moves: DEFAULT_MOVES },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty n by n rhombus; Black moves first",
        "players alternate placing a stone on any empty cell",
        "after each placement join the new stone to same-color neighbors",
        "a player wins when a connected group touches both opposite sides",
        "stop as soon as a player has a winning connection",
        "done: report the winner and the winning path",
    ],
};

export default module;
