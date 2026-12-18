/**
 * wang-tiling-solver.ts – Wang Tiling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Wang tile is a unit square whose four edges carry colors. A tiling of a
 * grid is valid when touching edges share a color, including the edges against
 * the outer border. The solver fills cells in row-major order and backtracks
 * when a choice cannot be extended, which is depth-first search with
 * constraint checking.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(tiles^(rows·cols)) in the worst case
 *   Space: O(rows·cols)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being filled is YELLOW (comparing).
 *   - Placed tiles are BLUE (active).
 *   - A rejected tile is RED (error).
 *   - The finished tiling is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A tile is rejected as soon as one shared edge disagrees.
 *   - The border acts like a fixed neighbor of color 0.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Tile edges in north, east, south, west order. */
interface Tile {
    n: number;
    e: number;
    s: number;
    w: number;
}

/** A small tile set whose edges use colors 0 and 1. */
const TILES: Tile[] = [
    { n: 0, e: 1, s: 1, w: 0 },
    { n: 0, e: 0, s: 0, w: 1 },
    { n: 1, e: 0, s: 0, w: 0 },
    { n: 0, e: 0, s: 1, w: 0 },
    { n: 0, e: 0, s: 0, w: 0 },
];
/** Grid dimensions and the color outside the grid. */
const ROWS = 3;
const COLS = 3;
const BORDER = 0;

/**
 * Grid cells, one per position.
 *
 * @param cells Tile index per cell, or -1 when empty.
 * @param states Optional visual overrides keyed by `row,col`.
 * @returns Cell entities.
 */
function makeCells(cells: number[][], states: Map<string, EntityState>): VisualEntity[] {
    const entities: VisualEntity[] = [];
    cells.forEach((row, r) => {
        row.forEach((tile, c) => {
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: tile < 0 ? "?" : `T${tile}`,
                value: tile,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return entities;
}

/**
 * The Wang Tiling generator.
 *
 * @param input Optional `{ rows, cols }`; the tile set is fixed.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: number; cols?: number } | null) ?? {};
    const rows = Math.max(1, Math.min(3, task.rows ?? ROWS));
    const cols = Math.max(1, Math.min(3, task.cols ?? COLS));
    const cells: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));

    let step = 0;
    let frames = 0;
    const MAX_FRAMES = 200;

    const emit = function* (
        line: number,
        description: string,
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
            entities: makeCells(cells, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
        step += 1;
    };

    yield* emit(
        0,
        `Empty ${rows}×${cols} grid, ${TILES.length} tiles, border color ${BORDER}.`,
        new Map(),
        {
            tiles: TILES.length,
        },
    );

    let solved = false;

    function* solve(): Generator<VisualFrame, boolean, unknown> {
        let row = -1;
        let col = -1;
        for (let r = 0; r < rows && row < 0; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                if ((cells[r]?.[c] ?? -1) < 0) {
                    row = r;
                    col = c;
                    break;
                }
            }
        }

        yield* emit(
            1,
            row < 0 ? "No empty cell remains." : `Next empty cell is (${row + 1}, ${col + 1}).`,
            row < 0 ? new Map() : new Map([[`${row},${col}`, "comparing"]]),
            row < 0 ? {} : { row, col },
        );

        if (row < 0) {
            solved = true;
            yield* emit(
                2,
                "Every cell is filled with matching edges: tiling complete.",
                new Map(),
                { complete: true },
            );
            return true;
        }

        for (let tile = 0; tile < TILES.length; tile += 1) {
            const candidate = TILES[tile];
            if (!candidate) {
                continue;
            }
            yield* emit(
                3,
                `Try tile T${tile} at (${row + 1}, ${col + 1}).`,
                new Map([[`${row},${col}`, "comparing"]]),
                {
                    tile,
                },
            );

            yield* emit(
                4,
                "Check the north and west edges against neighbors or the border.",
                new Map([[`${row},${col}`, "active"]]),
                {
                    tile,
                },
            );
            const north = row === 0 ? BORDER : (TILES[cells[row - 1]?.[col] ?? -1]?.s ?? -1);
            const west = col === 0 ? BORDER : (TILES[cells[row]?.[col - 1] ?? -1]?.e ?? -1);
            const northOk = candidate.n === north;
            const westOk = candidate.w === west;

            yield* emit(
                5,
                "Check the south and east edges where a neighbor is already fixed.",
                new Map([[`${row},${col}`, "active"]]),
                {
                    tile,
                },
            );
            const southNeighbor = cells[row + 1]?.[col] ?? -1;
            const eastNeighbor = cells[row]?.[col + 1] ?? -1;
            const south =
                southNeighbor >= 0
                    ? (TILES[southNeighbor]?.n ?? -1)
                    : row === rows - 1
                      ? BORDER
                      : -1;
            const east =
                eastNeighbor >= 0 ? (TILES[eastNeighbor]?.w ?? -1) : col === cols - 1 ? BORDER : -1;
            const southOk = south < 0 || candidate.s === south;
            const eastOk = east < 0 || candidate.e === east;

            if (!northOk || !westOk || !southOk || !eastOk) {
                yield* emit(
                    6,
                    `T${tile} mismatches an edge: reject it.`,
                    new Map([[`${row},${col}`, "error"]]),
                    {
                        tile,
                    },
                );
                continue;
            }

            const target = cells[row];
            if (target) {
                target[col] = tile;
            }
            yield* emit(3, `Place T${tile} and recurse.`, new Map([[`${row},${col}`, "sorted"]]), {
                tile,
            });
            if (yield* solve()) {
                return true;
            }
            if (target) {
                target[col] = -1;
            }
            yield* emit(
                7,
                `The recursion failed: remove T${tile} and try the next tile.`,
                new Map([[`${row},${col}`, "swapped"]]),
                {
                    tile,
                },
            );
        }
        return false;
    }

    yield* solve();
    yield* emit(
        8,
        solved ? "Return the first complete tiling." : "No tiling exists for this tile set.",
        new Map(),
        { solved },
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Wang tiles turn a geometric packing problem into a constraint problem: each cell must agree with its north and west neighbors when placed, and with its south and east neighbors once those are placed. Filling cells in a fixed order and undoing a choice when it leads to a dead end is exactly backtracking search over a grid.",
        invariants: [
            "Every filled pair of adjacent cells shares the color on their common edge.",
            "Every edge touching the outer border has the border color.",
            "A cell is never overwritten before its subtree is abandoned.",
            "Backtracking restores the grid to the state before the rejected tile.",
        ],
        correctness:
            "The search tries every tile for the first empty cell and recurses only when all currently checkable edges match. A complete grid therefore satisfies every edge constraint, and if a solution exists, one of the tried tiles must be its first tile, so depth-first search cannot miss it. Pruning on a mismatched edge only removes branches that can never be completed.",
        complexityRationale:
            "In the worst case every cell tries every tile, giving O(tiles^(rows·cols)) leaves. Each node checks at most four edges in constant time. The recursion stack and the grid use O(rows·cols) space, plus the tile table.",
        uses: [
            "Procedural texture and level generation",
            "Teaching constraint satisfaction and backtracking",
            "Modeling quasicrystal and aperiodic tiling rule sets",
        ],
        references: [
            "Wang, Proving theorems by pattern recognition II, Bell System Technical Journal, 1961",
            "Grünbaum and Shephard, Tilings and Patterns, 1987",
            "Berger, The undecidability of the domino problem, 1966",
        ],
        workedExample:
            "On a 2×2 board with border color 0, the first cell needs a tile with north 0 and west 0. With the tile set used here, T0 fits; its east edge 1 then forces the next tile to have west 1, and so on. When a later cell has no compatible tile, the solver removes the last tile and tries the next one.",
    },
    id: "wang-tiling-solver",
    name: "Wang Tiling",
    category: "geometry",
    complexity: { time: "O(tiles^(rows·cols))", space: "O(rows·cols)" },
    defaultInput: { rows: ROWS, cols: COLS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the grid, the tile set, and the border color",
        "pick the next empty cell in row-major order",
        "if no cell is empty, the tiling is complete",
        "try each tile in the tile set: place it and recurse",
        "check the north and west edges against neighbors and the border",
        "check the south and east edges when those neighbors are fixed",
        "if an edge mismatches, reject the tile",
        "if the recursion fails, remove the tile and try the next",
        "return the first complete tiling",
    ],
};

export default module;
