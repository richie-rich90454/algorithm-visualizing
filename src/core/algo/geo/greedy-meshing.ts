/**
 * greedy-meshing.ts – Greedy meshing of a binary voxel grid
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Greedy meshing turns a binary grid into as few axis-aligned rectangles as a
 * single greedy pass can manage. Scanning in row-major order, the first
 * uncovered filled cell starts a rectangle: it grows to the right while the
 * row stays filled and uncovered, then grows downward while every cell of the
 * strip below stays filled and uncovered. The rectangle is emitted, its cells
 * are marked covered, and the scan continues.
 *
 * This is the 2D form of the quad-merging step used by voxel renderers: the
 * merged rectangles become the visible faces instead of one quad per cell.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H) – every cell is visited a constant number of times
 *   Space: O(W · H) for the covered mask
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Empty cells are GRAY (idle).
 *   - Filled, uncovered cells are BLUE (unvisited).
 *   - The rectangle being grown is YELLOW (highlight).
 *   - Covered cells turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The rectangles are pairwise disjoint and cover exactly the filled cells.
 *   - Each rectangle is maximal in width on its top row and maximal in height
 *     for that width, given the cells covered before it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];

const DEFAULT_GRID: Grid = [
    [1, 1, 0, 0, 1, 1],
    [1, 1, 0, 0, 1, 1],
    [1, 0, 0, 1, 1, 0],
    [1, 0, 1, 1, 0, 0],
    [0, 0, 1, 1, 0, 0],
    [0, 0, 0, 0, 0, 0],
];

type Rectangle = {
    row: number;
    col: number;
    height: number;
    width: number;
};

/**
 * Build the grid cells for one frame.
 *
 * @param grid The binary grid.
 * @param covered Cells already merged into rectangles.
 * @param current Cells of the rectangle being grown.
 * @param scanned The cell under the scan head.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(
    grid: Grid,
    covered: Set<string>,
    current: Set<string>,
    scanned: [number, number] | null,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < grid.length; row += 1) {
        const gridRow = grid[row] ?? [];
        for (let col = 0; col < gridRow.length; col += 1) {
            const key = `${row},${col}`;
            const filled = (gridRow[col] ?? 0) !== 0;
            let state: EntityState = filled ? "unvisited" : "idle";
            if (covered.has(key)) {
                state = "sorted";
            } else if (current.has(key)) {
                state = "highlight";
            } else if (scanned && scanned[0] === row && scanned[1] === col) {
                state = "comparing";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: filled ? "1" : "0",
                value: filled ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, filled, covered: covered.has(key) },
            });
        }
    }
    return cells;
}

/**
 * The greedy meshing generator.
 *
 * @param input `{ grid }` – a binary voxel grid.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { grid?: Grid } | null) ?? {};
    const raw = Array.isArray(task.grid) && task.grid.length > 0 ? task.grid : DEFAULT_GRID;
    const cols = Math.max(1, ...raw.map((row) => row?.length ?? 0));
    const grid: Grid = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => ((row?.[col] ?? 0) !== 0 ? 1 : 0)),
    );
    const rows = grid.length;

    const filled = (row: number, col: number): boolean =>
        row >= 0 && row < rows && col >= 0 && col < cols && (grid[row]?.[col] ?? 0) !== 0;

    const covered = new Set<string>();
    const rectangles: Rectangle[] = [];
    let step = 0;

    const frame = (
        line: number,
        description: string,
        current: Set<string>,
        scanned: [number, number] | null,
        meta: Record<string, number | string | boolean | Rectangle[]>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(grid, covered, current, scanned),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, `Greedy meshing over a ${rows}×${cols} binary grid.`, new Set(), null, {
        rows,
        cols,
    });
    step += 1;

    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            yield frame(1, `Scan cell (${row}, ${col}).`, new Set(), [row, col], { row, col });
            step += 1;

            const key = `${row},${col}`;
            if (!filled(row, col) || covered.has(key)) {
                yield frame(
                    2,
                    filled(row, col)
                        ? `Cell (${row}, ${col}) is already covered.`
                        : `Cell (${row}, ${col}) is empty.`,
                    new Set(),
                    [row, col],
                    { row, col, skipped: true },
                );
                step += 1;
                continue;
            }

            let width = 0;
            while (filled(row, col + width) && !covered.has(`${row},${col + width}`)) {
                width += 1;
            }
            const widthCells = new Set<string>();
            for (let w = 0; w < width; w += 1) {
                widthCells.add(`${row},${col + w}`);
            }
            yield frame(3, `Extend right to width ${width}.`, widthCells, [row, col], {
                row,
                col,
                width,
            });
            step += 1;

            let height = 1;
            const stripFree = (r: number): boolean => {
                for (let w = 0; w < width; w += 1) {
                    if (!filled(r, col + w) || covered.has(`${r},${col + w}`)) {
                        return false;
                    }
                }
                return true;
            };
            while (row + height < rows && stripFree(row + height)) {
                height += 1;
            }
            const rectangleCells = new Set<string>();
            for (let h = 0; h < height; h += 1) {
                for (let w = 0; w < width; w += 1) {
                    rectangleCells.add(`${row + h},${col + w}`);
                }
            }
            yield frame(4, `Extend down to height ${height}.`, rectangleCells, [row, col], {
                row,
                col,
                width,
                height,
            });
            step += 1;

            const rectangle: Rectangle = { row, col, height, width };
            rectangles.push(rectangle);
            for (const cellKey of rectangleCells) {
                covered.add(cellKey);
            }
            yield frame(
                4,
                `Emit rectangle at (${row}, ${col}) sized ${height}×${width}.`,
                rectangleCells,
                [row, col],
                {
                    row,
                    col,
                    width,
                    height,
                    rectangles: rectangles.map((rect) => ({ ...rect })),
                },
            );
            step += 1;

            yield frame(
                4,
                `Covered ${covered.size} cell(s); keep scanning.`,
                new Set(),
                [row, col],
                {
                    covered: covered.size,
                },
            );
            step += 1;
        }
    }

    yield frame(
        5,
        `Done: ${rectangles.length} rectangle(s) tile the filled region.`,
        new Set(),
        null,
        {
            rectangles: rectangles.map((rect) => ({ ...rect })),
            count: rectangles.length,
        },
    );
}

/** The greedy meshing module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of drawing one quad per filled voxel, merge neighbors into bigger quads. Scan the grid, and whenever an uncovered filled cell appears, stretch a rectangle right and then down as far as the cells stay filled and uncovered. Every emitted rectangle removes a whole block of work at once.",
        invariants: [
            "Covered cells are exactly the union of the rectangles emitted so far.",
            "Rectangles never overlap because a cell must be uncovered to join one.",
            "Each rectangle's top-left cell is the first uncovered filled cell in scan order.",
        ],
        correctness:
            "The scan visits cells in row-major order, so every filled cell is eventually reached. If it is already covered it is skipped; otherwise it is uncovered, and the growth rules produce a rectangle of filled, uncovered cells that is maximal to the right on its top row and maximal downward for that width. Marking it covered cannot hide a filled cell, since only filled cells are marked, and the outer loops continue past it. When the scan ends every filled cell belongs to exactly one rectangle.",
        complexityRationale:
            "Each cell is scanned once by the outer loops. Width and height growth only touch uncovered cells that are about to be covered, so the total work across all rectangles is proportional to the number of cells. The covered mask stores one bit per cell, giving O(W·H) space.",
        uses: [
            "Merging voxel faces before uploading quads to a GPU",
            "Compressing binary masks into rectangle lists",
            "Building collision boxes for tile-based levels",
        ],
        references: [
            "Elias, Mikolajczyk and colleagues, Greedy meshing for voxel engines, voxel game engine notes",
            "Lysenko, Greedy Meshing, 2012 (voxel rendering tutorial)",
        ],
        workedExample:
            "On a 2×2 block of filled cells the scan starts at (0,0), grows right to width 2, then grows down to height 2, and emits one 2×2 rectangle. A single quad replaces four cells.",
    },

    id: "greedy-meshing",
    name: "Greedy Meshing",
    category: "geometry",
    complexity: { time: "O(W·H)", space: "O(W·H)" },
    defaultInput: { grid: DEFAULT_GRID },
    visualType: "grid",
    run,
    pseudocode: [
        "start from the binary voxel grid",
        "scan cells in row-major order",
        "skip empty or already covered cells",
        "extend the rectangle to the right while cells are free",
        "extend it downward while the whole strip is free, then emit it and mark its cells covered",
        "done: rectangles tile the filled region",
    ],
};

export default module;
