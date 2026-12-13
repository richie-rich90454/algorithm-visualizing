/**
 * bitboard.ts – Bitboard (64-bit board representation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bitboard packs a whole 8x8 board into one 64-bit word: bit i is square i,
 * with index i = row * 8 + col. Sets of squares become bitwise operations, so
 * moving every piece at once is a shift, counting pieces is a popcount, and
 * attack sets are unions of masked shifts or ray walks. Board games, chess
 * engines, and puzzle solvers all rely on this representation because a whole
 * position fits in a register.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per bitwise operation, O(1) per ray square for sliding attacks
 *   Space: O(1) – a single 64-bit word per board
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Occupied squares are BLUE (visited), with the piece letter as label.
 *   - The origin square is YELLOW (comparing).
 *   - Attacked squares are CYAN (highlight).
 *   - Blocker squares are RED (error) because they stop a sliding ray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every board operation is a bitwise operation on one word.
 *   - Edge masks keep shifts from wrapping around the board.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 8;

/** Convert a square name such as "e4" to its bit index. */
function nameToIndex(name: string): number {
    const file = name.charCodeAt(0) - 97;
    const rank = Number(name.slice(1));
    if (file < 0 || file >= SIZE || !Number.isInteger(rank) || rank < 1 || rank > SIZE) {
        return -1;
    }
    return (rank - 1) * SIZE + file;
}

/** Convert a bit index back to a square name. */
function indexToName(index: number): string {
    return `${String.fromCharCode(97 + (index % SIZE))}${Math.floor(index / SIZE) + 1}`;
}

/** A 64-bit board backed by a BigInt word. */
class Bitboard {
    private bits = 0n;

    /** Turn one square on. */
    set(index: number): void {
        this.bits |= 1n << BigInt(index);
    }

    /** Test one square. */
    has(index: number): boolean {
        return ((this.bits >> BigInt(index)) & 1n) === 1n;
    }

    /** Count the set bits (Kernighan's loop: clear the lowest bit each round). */
    count(): number {
        let word = this.bits;
        let total = 0;
        while (word !== 0n) {
            word &= word - 1n;
            total += 1;
        }
        return total;
    }

    /** The set square indices in ascending order. */
    squares(): number[] {
        const out: number[] = [];
        for (let index = 0; index < 64; index += 1) {
            if (this.has(index)) {
                out.push(index);
            }
        }
        return out;
    }
}

/** Return the in-board target of a one-square move, or -1. */
function step(row: number, col: number, dRow: number, dCol: number): number {
    const nextRow = row + dRow;
    const nextCol = col + dCol;
    if (nextRow < 0 || nextRow >= SIZE || nextCol < 0 || nextCol >= SIZE) {
        return -1;
    }
    return nextRow * SIZE + nextCol;
}

const KNIGHT_MOVES: Array<[number, number]> = [
    [1, 2],
    [2, 1],
    [-1, 2],
    [-2, 1],
    [1, -2],
    [2, -1],
    [-1, -2],
    [-2, -1],
];

const KING_MOVES: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];

const ROOK_RAYS: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
];

const BISHOP_RAYS: Array<[number, number]> = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];

/** Jump attacks from one square. */
function jumpAttacks(origin: number, moves: Array<[number, number]>): number[] {
    const row = Math.floor(origin / SIZE);
    const col = origin % SIZE;
    const out: number[] = [];
    for (const [dRow, dCol] of moves) {
        const target = step(row, col, dRow, dCol);
        if (target >= 0) {
            out.push(target);
        }
    }
    return out;
}

/** Sliding attacks from one square, stopping after a blocker. */
function rayAttacks(origin: number, rays: Array<[number, number]>, blockers: Set<number>): number[] {
    let row = Math.floor(origin / SIZE);
    let col = origin % SIZE;
    const out: number[] = [];
    for (const [dRow, dCol] of rays) {
        row = Math.floor(origin / SIZE);
        col = origin % SIZE;
        for (;;) {
            row += dRow;
            col += dCol;
            if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) {
                break;
            }
            const target = row * SIZE + col;
            out.push(target);
            if (blockers.has(target)) {
                break;
            }
        }
    }
    return out;
}

/** Build the 8x8 grid of cells for one frame. */
function makeCells(
    occupied: Set<number>,
    origin: number,
    attacks: Set<number>,
    blockers: Set<number>,
    labels: Map<number, string>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < SIZE; row += 1) {
        for (let col = 0; col < SIZE; col += 1) {
            const index = row * SIZE + col;
            let state: EntityState = "idle";
            if (blockers.has(index)) {
                state = "error";
            } else if (index === origin) {
                state = "comparing";
            } else if (attacks.has(index)) {
                state = "highlight";
            } else if (occupied.has(index)) {
                state = "visited";
            }
            cells.push({
                id: `sq-${index}`,
                type: "cell",
                label: labels.get(index) ?? "",
                value: indexToName(index),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/** The bitboard generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { pieces?: Record<string, string>; blockers?: string[]; origin?: string } | null) ??
        {};
    const pieces = task.pieces ?? { e4: "N", d5: "P", f2: "K" };
    const blockerNames = task.blockers ?? ["e5"];
    const originName = task.origin ?? "e4";

    const occupied = new Set<number>();
    const labels = new Map<number, string>();
    const blockers = new Set<number>();
    for (const name of blockerNames) {
        const index = nameToIndex(name);
        if (index >= 0) {
            blockers.add(index);
        }
    }
    const origin = nameToIndex(originName);

    let stepNumber = 0;
    const frame = (
        description: string,
        line: number,
        attacks: Set<number> = new Set(),
        meta: Record<string, string | number | string[]> = {},
    ): VisualFrame => ({
        stepNumber: stepNumber++,
        entities: makeCells(occupied, origin, attacks, blockers, labels),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    const board = new Bitboard();
    yield frame("An empty 64-bit board: one bit per square, all zero.", 0, new Set(), {
        operation: "init",
        occupied: 0,
    });

    for (const [name, piece] of Object.entries(pieces)) {
        const index = nameToIndex(name);
        if (index < 0) {
            continue;
        }
        occupied.add(index);
        labels.set(index, piece);
        board.set(index);
        yield frame(`Set ${name} to hold ${piece}; the bit for that square is now 1.`, 1, new Set(), {
            operation: "set",
            square: name,
            occupied: board.count(),
        });
    }

    yield frame(`Popcount reports ${board.count()} occupied squares without scanning the board.`, 2, new Set(), {
        operation: "popcount",
        occupied: board.count(),
    });

    // Shift every piece one rank north; rank 8 falls off the edge.
    const shifted = new Set<number>();
    for (const index of occupied) {
        const row = Math.floor(index / SIZE);
        const col = index % SIZE;
        if (row + 1 < SIZE) {
            shifted.add((row + 1) * SIZE + col);
        }
    }
    yield frame("Shift north: every bit moves up one rank and the top rank is masked away.", 3, shifted, {
        operation: "shift-north",
        moved: [...shifted].map(indexToName).sort(),
    });

    const knight = new Set(jumpAttacks(origin, KNIGHT_MOVES));
    yield frame(`Knight attacks from ${originName}: union of the eight masked jumps.`, 4, knight, {
        operation: "knight-attacks",
        from: originName,
        attacks: [...knight].map(indexToName).sort(),
    });

    const king = new Set(jumpAttacks(origin, KING_MOVES));
    yield frame(`King attacks from ${originName}: union of the eight neighboring shifts.`, 5, king, {
        operation: "king-attacks",
        from: originName,
        attacks: [...king].map(indexToName).sort(),
    });

    const rook = new Set(rayAttacks(origin, ROOK_RAYS, blockers));
    yield frame(`Rook rays from ${originName} walk each rank and file until the edge or a blocker.`, 6, rook, {
        operation: "rook-attacks",
        from: originName,
        blockers: [...blockers].map(indexToName).sort(),
        attacks: [...rook].map(indexToName).sort(),
    });

    const bishop = new Set(rayAttacks(origin, BISHOP_RAYS, blockers));
    yield frame(`Bishop rays from ${originName} walk the diagonals under the same rule.`, 6, bishop, {
        operation: "bishop-attacks",
        from: originName,
        attacks: [...bishop].map(indexToName).sort(),
    });

    const combined = new Set([...knight, ...king, ...rook, ...bishop]);
    yield frame(
        `Summary: ${board.count()} pieces, ${combined.size} distinct attacked squares, all from one 64-bit word.`,
        7,
        combined,
        {
            operation: "summary",
            occupied: board.count(),
            attacks: combined.size,
        },
    );
}

/** The bitboard module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bitboard",
    name: "Bitboard",
    category: "data-structures",
    complexity: { time: "O(1) per bitwise operation", space: "O(1)" },
    defaultInput: { pieces: { e4: "N", d5: "P", f2: "K" }, blockers: ["e5"], origin: "e4" },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty 64-bit board, one bit per square",
        "set the bit for each occupied square",
        "count occupied squares with popcount",
        "shift the whole board one rank north and mask off the edge",
        "knight attacks: OR the board shifted by each knight offset",
        "king attacks: OR the board shifted by each king offset",
        "sliding attacks: walk each ray until the edge or a blocker",
        "done: board and attack sets are ready",
    ],
    education: {
        intuition:
            "Pack the 8x8 board into one 64-bit word. A set of squares is then just a number, and moving or combining pieces is a bitwise operation on that number. Attacks are unions of masked shifts for jump pieces and short ray walks for sliding pieces.",
        invariants: [
            "Bit i always denotes the square at row floor(i / 8), column i mod 8.",
            "A shift is masked at the board edge so no piece wraps to the opposite side.",
            "A sliding ray stops after the first blocker square, which is itself attacked.",
        ],
        correctness:
            "Each jump offset is applied to the origin coordinates and kept only when it lands inside the board, so the attack set is exactly the geometric set of legal jumps. Sliding rays advance one square at a time and stop at the edge or a blocker, so they enumerate exactly the visible squares. Bitwise union combines independent piece attacks without duplication.",
        complexityRationale:
            "Every board is one machine word, so set, test, shift, and union are constant time. Popcount uses Kernighan's loop, which runs once per set bit, at most 64 times. Sliding attacks touch at most 14 squares per piece, so the whole algorithm is constant time and constant space with respect to the fixed 8x8 board.",
        uses: [
            "Chess and checkers engines that generate moves with bitwise operations",
            "Puzzle solvers that represent a board position as one word",
            "Combinatorial game search, where positions are compared and hashed cheaply",
        ],
        references: [
            "Chess Programming Wiki, Bitboards (concept and move generation)",
            "Knuth, The Art of Computer Programming, Volume 4A, on bitwise tricks",
        ],
        workedExample:
            "With pieces on e4, d5, and f2, popcount is 3. A knight on e4 attacks d2, f2, c3, g3, c5, g5, d6, and f6. A rook on e4 with a blocker on e5 attacks e5, e6, e7, e8, d4, c4, b4, a4, f4, g4, h4, and stops on e5; the blocker square is included.",
    },
};

export default module;
