/**
 * thermal-erosion.ts - Thermal Erosion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Thermal erosion simulates material sliding downhill when a slope is steeper
 * than a threshold (the talus angle). Material moves from a cell to lower
 * neighbors in proportion to how far each drop exceeds the threshold.
 *
 *   transfer(cell -> neighbor) = rate * (h[cell] - h[neighbor] - talus)
 *
 * Every transfer is subtracted from one cell and added to another, so total
 * mass is conserved.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(passes * rows * cols)
 *   Space: O(rows * cols)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being examined is YELLOW (comparing).
 *   - Cells that gained material are BLUE (active).
 *   - Cells that lost material are PURPLE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Total mass is conserved.
 *   - The maximum height never increases.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_HEIGHTS: number[][] = [
    [1, 1, 1, 1, 1],
    [1, 2, 2, 2, 1],
    [1, 2, 6, 2, 1],
    [1, 2, 2, 2, 1],
    [1, 1, 1, 1, 1],
];

/**
 * Build the height grid.
 *
 * @param heights The height matrix.
 * @param delta Material change during the current pass.
 * @param active `row,col` of the cell under examination, if any.
 * @returns Cell entities for the grid layout.
 */
function makeCells(
    heights: number[][],
    delta: number[][],
    active: string | null = null,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < heights.length; row += 1) {
        const line = heights[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col] ?? 0;
            const change = delta[row]?.[col] ?? 0;
            let state: EntityState = "idle";
            if (active === `${row},${col}`) state = "comparing";
            else if (change > 0) state = "active";
            else if (change < 0) state = "highlight";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value.toFixed(2),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, delta: change },
            });
        }
    }
    return cells;
}

/**
 * The Thermal Erosion generator.
 *
 * @param input `{ heights, talus, passes }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { heights?: number[][]; talus?: number; passes?: number } | null) ?? {};
    const source = task.heights ?? DEFAULT_HEIGHTS;
    const heights = source.map((row) => row.map((value) => Number(value) || 0));
    const talus = Math.max(0, task.talus ?? 0.5);
    const passes = Math.max(0, Math.min(12, Math.floor(task.passes ?? 6)));
    const rows = heights.length;
    const cols = heights[0]?.length ?? 0;

    let step = 0;
    const emptyDelta = heights.map((row) => row.map(() => 0));
    yield {
        stepNumber: step,
        entities: makeCells(heights, emptyDelta),
        edges: [],
        description: `Set up a ${rows}x${cols} terrain with talus ${talus}; mass is conserved as material slides.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, cols, talus },
    };
    step += 1;

    for (let pass = 0; pass < passes; pass += 1) {
        const delta = heights.map((row) => row.map(() => 0));
        yield {
            stepNumber: step,
            entities: makeCells(heights, delta),
            edges: [],
            description: `Pass ${pass + 1} of ${passes}: scan every cell for unstable drops.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { pass: pass + 1 },
        };
        step += 1;

        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const here = heights[row]?.[col] ?? 0;
                const neighbors: Array<[number, number]> = [
                    [row - 1, col],
                    [row + 1, col],
                    [row, col - 1],
                    [row, col + 1],
                ];
                yield {
                    stepNumber: step,
                    entities: makeCells(heights, delta, `${row},${col}`),
                    edges: [],
                    description: `Compare (${row}, ${col}) = ${here.toFixed(2)} with its lower neighbors.`,
                    codeLineNumber: 2,
                    layout: "grid",
                    meta: { row, col },
                };
                step += 1;

                const drops: Array<{ r: number; c: number; excess: number }> = [];
                for (const [r, c] of neighbors) {
                    if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
                    const other = heights[r]?.[c] ?? 0;
                    const excess = here - other - talus;
                    if (excess > 0) drops.push({ r, c, excess });
                }
                if (drops.length === 0) continue;

                yield {
                    stepNumber: step,
                    entities: makeCells(heights, delta, `${row},${col}`),
                    edges: [],
                    description: `${drops.length} drop(s) exceed talus ${talus} at (${row}, ${col}) - material is unstable.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { row, col, unstable: drops.length },
                };
                step += 1;

                let moved = 0;
                for (const drop of drops) {
                    const amount = 0.25 * drop.excess;
                    delta[row]![col] = (delta[row]?.[col] ?? 0) - amount;
                    delta[drop.r]![drop.c] = (delta[drop.r]?.[drop.c] ?? 0) + amount;
                    moved += amount;
                }
                yield {
                    stepNumber: step,
                    entities: makeCells(heights, delta, `${row},${col}`),
                    edges: [],
                    description: `Move ${moved.toFixed(3)} units downhill from (${row}, ${col}); total mass is unchanged.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { row, col, moved },
                };
                step += 1;
            }
        }

        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                heights[row]![col] = (heights[row]?.[col] ?? 0) + (delta[row]?.[col] ?? 0);
            }
        }
    }

    let mass = 0;
    let maxHeight = 0;
    for (const row of heights) {
        for (const value of row) {
            mass += value;
            maxHeight = Math.max(maxHeight, value);
        }
    }

    const finalDelta = heights.map((row) => row.map(() => 0));
    yield {
        stepNumber: step,
        entities: makeCells(heights, finalDelta).map((cell) => ({ ...cell, state: "sorted" as const })),
        edges: [],
        description: `Eroded terrain after ${passes} passes: mass ${mass.toFixed(3)}, peak ${maxHeight.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { heights, mass, maxHeight },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A pile of sand cannot keep a slope steeper than its angle of repose. Thermal erosion enforces that rule locally: whenever a cell is much higher than a neighbor, some of the excess slides down. Because material is only moved, never created or destroyed, the total mass stays fixed.",
        invariants: [
            "The sum of all heights is constant across passes.",
            "No cell ever rises above the maximum height of the previous pass.",
            "Each transfer removes material from a higher cell and adds it to a lower one.",
        ],
        correctness:
            "Each transfer is balanced, so mass conservation is immediate. For the maximum, a receiver's gain from one donor is at most a quarter of the donor's height above it; with at most four donors the receiver cannot exceed the old global maximum. Repeated passes therefore converge to a state where no drop exceeds the talus threshold.",
        complexityRationale:
            "One pass visits every cell and its four neighbors, which is linear in the number of cells. Repeating for a fixed number of passes keeps the total linear. Two height-sized buffers, the grid and its delta, use quadratic-in-side space, i.e. linear in the cell count.",
        uses: [
            "Terrain generation and landslide simulation",
            "Relaxing noisy meshes and height fields",
            "Physical modeling of granular material",
        ],
        references: [
            "Musgrave et al., The Synthesis and Rendering of Eroded Fractal Terrains, SIGGRAPH 1989",
            "Olsen, Revisiting Thermal Erosion, 2004",
        ],
        workedExample:
            "A 3x3 grid with a center height of 9 and all other heights 0, talus 1: the center has four drops of 8, each transferring 0.25 * 7 = 1.75, so 7 units leave the center and each neighbor gains 1.75. Total mass stays 9 and the peak falls to 2.",
    },
    id: "thermal-erosion",
    name: "Thermal Erosion",
    category: "geometry",
    complexity: { time: "O(passes \u00b7 cells)", space: "O(cells)" },
    defaultInput: { heights: DEFAULT_HEIGHTS, talus: 0.5, passes: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the height grid and a slope threshold talus",
        "repeat for a fixed number of passes",
        "for each cell, compare its height with each lower neighbor",
        "if the drop exceeds talus, material is unstable",
        "move a fraction of the excess downhill, conserving total mass",
        "after the passes, steep drops are smoothed into the eroded terrain",
    ],
};

export default module;
