/**
 * morphological-erode-dilate.ts – Binary erosion and dilation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Morphological erosion keeps a foreground cell only when every cell under
 * the structuring element is foreground; dilation sets a cell when at least
 * one cell under the element is foreground. With a square element of radius
 * r, erosion peels r layers off every shape and dilation adds r layers. The
 * pair is the basic building block of opening, closing, and skeletonization.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H · k²) for a W×H image and a k×k element
 *   Space: O(W · H) for the source and the two outputs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Foreground cells are GREEN (sorted); background cells are GRAY.
 *   - The cell being decided is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Erosion is a subset of the source; dilation is a superset.
 *   - Both operations commute with the element's reflection order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];

const DEFAULT_IMAGE: Grid = [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
];

function normalize(raw: Grid): Grid {
    const cols = Math.max(1, raw[0]?.length ?? 1);
    return raw.map((row) =>
        Array.from({ length: cols }, (_, col) => (Number(row?.[col] ?? 0) === 1 ? 1 : 0)),
    );
}

function makeCells(
    grid: Grid,
    current: [number, number] | null,
    phase: string,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < grid.length; row += 1) {
        const line = grid[row] ?? [];
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col] ?? 0;
            const isCurrent = current !== null && current[0] === row && current[1] === col;
            const state: EntityState = isCurrent
                ? "comparing"
                : value === 1
                  ? "sorted"
                  : "unvisited";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === 1 ? "1" : "0",
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, value, phase },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Grid; radius?: number } | null) ?? {};
    const source = normalize(Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE);
    const radius = Math.max(0, Math.min(3, Math.floor(task.radius ?? 1)));
    const rows = source.length;
    const cols = source[0]?.length ?? 0;

    let step = 0;
    const frame = (
        line: number,
        description: string,
        grid: Grid,
        current: [number, number] | null,
        phase: string,
        extra: Record<string, number | number[] | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(grid, current, phase),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            phase,
            row: current?.[0] ?? -1,
            col: current?.[1] ?? -1,
            output: grid.flat(),
            ...extra,
        },
    });

    yield frame(0, `Read a ${rows}×${cols} binary image and a square element of radius ${radius}.`, source, null, "read");
    step += 1;

    const foreground = (grid: Grid, row: number, col: number): number => {
        if (row < 0 || row >= rows || col < 0 || col >= cols) return 0;
        return grid[row]?.[col] ?? 0;
    };

    // Erosion: keep only cells whose whole neighborhood is foreground.
    const eroded: Grid = source.map((line) => line.map(() => 0));
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            let keep = true;
            for (let dr = -radius; dr <= radius && keep; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    if (foreground(source, row + dr, col + dc) === 0) {
                        keep = false;
                        break;
                    }
                }
            }
            (eroded[row] as number[])[col] = keep ? 1 : 0;
            yield frame(
                keep ? 1 : 2,
                keep
                    ? `Erosion: every neighbor of cell (${row}, ${col}) is foreground, keep it.`
                    : `Erosion: cell (${row}, ${col}) sees a background neighbor, clear it.`,
                eroded,
                [row, col],
                "erode",
                { kept: keep ? 1 : 0 },
            );
            step += 1;
        }
    }
    yield frame(5, "Erosion complete: the shape has shrunk by one element radius.", eroded, null, "erode", {
        eroded: eroded.flat(),
    });
    step += 1;

    // Dilation: set a cell when any neighbor is foreground.
    const dilated: Grid = source.map((line) => line.map(() => 0));
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            let grow = false;
            for (let dr = -radius; dr <= radius && !grow; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    if (foreground(source, row + dr, col + dc) === 1) {
                        grow = true;
                        break;
                    }
                }
            }
            (dilated[row] as number[])[col] = grow ? 1 : 0;
            yield frame(
                grow ? 3 : 4,
                grow
                    ? `Dilation: cell (${row}, ${col}) touches a foreground neighbor, set it.`
                    : `Dilation: cell (${row}, ${col}) touches no foreground, leave it clear.`,
                dilated,
                [row, col],
                "dilate",
                { grown: grow ? 1 : 0 },
            );
            step += 1;
        }
    }
    yield frame(5, "Dilation complete: the shape has grown by one element radius.", dilated, null, "dilate", {
        dilated: dilated.flat(),
    });
    step += 1;

    yield frame(6, "Done: erosion shrank the shape and dilation expanded it.", dilated, null, "done", {
        eroded: eroded.flat(),
        dilated: dilated.flat(),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the structuring element as a stencil slid over every cell. Erosion asks whether the stencil fits entirely inside the foreground, so it eats away boundaries. Dilation asks whether the stencil touches any foreground at all, so it paints the stencil wherever it lands. Repeating one or the other thickens or thins shapes by the stencil's size.",
        invariants: [
            "The eroded image is a subset of the source image.",
            "The source image is a subset of the dilated image.",
            "Both operations are translation invariant: shifting the input shifts the output."
        ],
        correctness:
            "For each cell the algorithm evaluates exactly the definition of erosion or dilation over the full stencil. Out-of-bounds cells are treated as background, which matches the usual zero-padding convention. Since every cell is decided independently and written once, the output equals the mathematical erosion or dilation of the padded input.",
        complexityRationale:
            "There are W·H cells and each examines a k×k stencil, so one pass costs O(W·H·k²). Two passes plus stored grids give O(W·H) space. With a fixed small radius this is effectively linear in the number of pixels.",
        uses: [
            "Cleaning binary masks before contour tracing",
            "Separating touching objects with an erosion",
            "Closing small holes with a dilation followed by an erosion"
        ],
        references: [
            "Serra, Image Analysis and Mathematical Morphology, 1982",
            "Gonzalez and Woods, Digital Image Processing, Chapter 9"
        ],
        workedExample:
            "A 3×3 square of foreground with a 3×3 element erodes to its single center cell, because only the center has all eight neighbors foreground. Dilating that single cell back with the same element restores the full square, which is the opening of the original shape."
    },

    id: "morphological-erode-dilate",
    name: "Morphological Erosion and Dilation",
    category: "geometry",
    complexity: { time: "O(W · H · k²)", space: "O(W · H)" },
    defaultInput: { image: DEFAULT_IMAGE, radius: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the binary image and the square structuring element",
        "erosion: keep a foreground cell only if every neighbor in the element is foreground",
        "otherwise clear the cell in the eroded image",
        "dilation: set a cell if any neighbor in the element is foreground",
        "otherwise leave the cell clear in the dilated image",
        "finish the sweep once every cell has been decided",
        "done: erosion shrinks shapes and dilation grows them",
    ],
};

export default module;
