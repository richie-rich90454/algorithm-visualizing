/**
 * d8-flow-accumulation.ts – D8 flow direction and accumulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each cell of a terrain grid drains toward its steepest downhill neighbor
 * among the eight surrounding cells (the D8 model). Ties are broken by a fixed
 * neighbor order. Processing cells from highest to lowest lets every cell pass
 * its accumulated flow downstream:
 *
 *   acc[down] += acc[cell],      acc starts at 1 for every cell.
 *
 * Cells with no lower neighbor are sinks. The result is the drainage network:
 * large accumulation values trace valleys and rivers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(cells log cells) – dominated by the height sort
 *   Space: O(cells)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every terrain cell is a grid cell labeled with its height.
 *   - The current cell is YELLOW; processed cells GREEN; sinks RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Flow moves strictly downhill, so the direction graph is acyclic.
 *   - Summing accumulation over all sinks counts every cell exactly once.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];

const NEIGHBORS: Array<[number, number]> = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
    [1, 0],
    [1, -1],
    [0, -1],
];

/** The D8 generator. Input: `{ heights }`. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { heights?: Grid } | null) ?? {};
    const heights: Grid =
        task.heights ?? [
            [5, 4, 3, 2, 1],
            [6, 5, 4, 3, 2],
            [7, 6, 5, 4, 3],
            [8, 7, 6, 5, 4],
            [9, 8, 7, 6, 5],
        ];
    const rows = heights.length;
    const cols = heights[0]?.length ?? 0;
    const cell = 44;

    const entities: VisualEntity[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: String(heights[r]?.[c] ?? 0),
                value: heights[r]?.[c] ?? 0,
                state: "idle",
                x: c * cell,
                y: r * cell,
                width: cell - 2,
                height: cell - 2,
                metadata: { row: r, col: c, height: heights[r]?.[c] ?? 0, dir: -1, acc: 1 },
            });
        }
    }

    const direction: number[] = new Array(rows * cols).fill(-1);
    const acc: number[] = new Array(rows * cols).fill(1);

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | number[] | string>,
    ) => ({
        stepNumber: step,
        entities: entities.map((entity) => ({ ...entity })),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid" as const,
        meta,
    });

    yield snapshot(`D8 drainage on a ${rows}×${cols} terrain grid.`, 0, { rows, cols });
    step += 1;

    // Direction pass.
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const index = r * cols + c;
            const h = heights[r]?.[c] ?? 0;
            let best = -1;
            let bestSlope = 0;
            for (let k = 0; k < NEIGHBORS.length; k += 1) {
                const [dr, dc] = NEIGHBORS[k]!;
                const nr = r + dr;
                const nc = c + dc;
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                const drop = h - (heights[nr]?.[nc] ?? 0);
                const slope = drop / (dr !== 0 && dc !== 0 ? Math.SQRT2 : 1);
                if (slope > bestSlope + 1e-12) {
                    bestSlope = slope;
                    best = k;
                }
            }
            for (const entity of entities) entity.state = entity.state === "error" ? "error" : "idle";
            const current = entities[index];
            if (current) current.state = "active";
            yield snapshot(
                `Cell (${r}, ${c}): steepest drop ${bestSlope.toFixed(3)} toward ${best >= 0 ? `neighbor ${best}` : "nothing"}.`,
                1,
                { row: r, col: c, slope: bestSlope, neighbor: best },
            );
            step += 1;
            direction[index] = best;
            if (current) {
                current.state = best >= 0 ? "sorted" : "error";
                current.metadata = { ...current.metadata, dir: best };
            }
            yield snapshot(
                best >= 0
                    ? `Store D8 direction ${best} for (${r}, ${c}).`
                    : `(${r}, ${c}) has no lower neighbor: it is a sink.`,
                best >= 0 ? 2 : 5,
                { row: r, col: c, dir: best },
            );
            step += 1;
        }
    }

    // Accumulation pass, highest first.
    const order = Array.from({ length: rows * cols }, (_, i) => i).sort((a, b) => {
        const ha = heights[Math.floor(a / cols)]?.[a % cols] ?? 0;
        const hb = heights[Math.floor(b / cols)]?.[b % cols] ?? 0;
        return hb - ha || Math.floor(a / cols) - Math.floor(b / cols) || (a % cols) - (b % cols);
    });
    yield snapshot(
        `Process cells from highest to lowest: [${order.slice(0, 8).join(", ")}${order.length > 8 ? ", …" : ""}].`,
        3,
        { order },
    );
    step += 1;

    for (const index of order) {
        const r = Math.floor(index / cols);
        const c = index % cols;
        const dir = direction[index] ?? -1;
        for (const entity of entities) {
            if (entity.state !== "error") entity.state = "idle";
        }
        const current = entities[index];
        if (current) current.state = "active";
        if (dir >= 0) {
            const [dr, dc] = NEIGHBORS[dir]!;
            const nr = r + dr;
            const nc = c + dc;
            const downIndex = nr * cols + nc;
            acc[downIndex] = (acc[downIndex] ?? 1) + (acc[index] ?? 1);
            const downEntity = entities[downIndex];
            if (downEntity) {
                downEntity.state = "comparing";
                downEntity.metadata = {
                    ...downEntity.metadata,
                    acc: acc[downIndex] ?? 1,
                };
            }
        }
        if (current) {
            current.metadata = { ...current.metadata, acc: acc[index] ?? 1 };
        }
        yield snapshot(
            dir >= 0
                ? `(${r}, ${c}) has ${acc[index]} units; add them to its downstream neighbor.`
                : `(${r}, ${c}) is a sink: its ${acc[index]} units stay here.`,
            4,
            { row: r, col: c, acc: acc[index] ?? 1, dir },
        );
        step += 1;
    }

    const flatAcc = acc.slice();
    const sinks = direction.map((d, i) => (d < 0 ? i : -1)).filter((i) => i >= 0);
    const sinkTotal = sinks.reduce((sum, i) => sum + (acc[i] ?? 0), 0);
    yield snapshot(
        `Done: ${sinks.length} sinks collect all ${sinkTotal} units, one per cell.`,
        6,
        { acc: flatAcc, sinks, sinkTotal },
    );
}

/** The D8 flow accumulation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Water on a hillside runs downhill. The D8 model lets each cell send all of its water to the single steepest of its eight neighbors, so tracing arrows downstream draws the valleys. Counting how much water passes through each cell turns the arrow field into a drainage map.",
        invariants: [
            "Every flow arrow points to a strictly lower cell, so following arrows always ends at a sink.",
            "Accumulation is conserved: what enters a cell either leaves it or stays because it is a sink.",
            "After processing, each cell's accumulation equals the number of cells that drain through it.",
        ],
        correctness:
            "Sorting by decreasing height means a cell is processed only after every cell that can drain into it, since those are strictly higher. The update acc[down] += acc[cell] therefore propagates the full upstream count exactly once along each arrow. Because arrows strictly decrease height there are no cycles, so the process terminates, and summing accumulation over sinks counts every cell exactly once.",
        complexityRationale:
            "Finding the steepest neighbor is O(1) per cell (eight candidates), so the direction pass is O(cells). Sorting the cells by height costs O(cells log cells), and the accumulation pass is O(cells). The height, direction, and accumulation arrays take O(cells) space.",
        uses: [
            "Hydrological modeling of rivers and watersheds",
            "Predicting erosion and sediment transport",
            "Terrain analysis in GIS and civil engineering",
        ],
        references: [
            "O'Callaghan and Mark, The extraction of drainage networks from digital elevation data, 1984",
            "Tarboton, A new method for the determination of flow directions and upslope areas, 1997",
        ],
        workedExample:
            "On a ramp that decreases to the right, every cell points right. The rightmost column are sinks, and each receives the row's worth of cells: the top-right sink collects 5 units on a 5×5 grid. Summing over the five sinks gives 25, the total cell count.",
    },

    id: "d8-flow-accumulation",
    name: "D8 Flow Accumulation",
    category: "geometry",
    complexity: { time: "O(cells log cells)", space: "O(cells)" },
    defaultInput: {
        heights: [
            [5, 4, 3, 2, 1],
            [6, 5, 4, 3, 2],
            [7, 6, 5, 4, 3],
            [8, 7, 6, 5, 4],
            [9, 8, 7, 6, 5],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with terrain heights on a grid",
        "for each cell find the steepest downhill neighbor",
        "store the D8 direction (one of eight neighbors)",
        "process cells from highest to lowest",
        "add each cell's flow to its downstream neighbor",
        "a cell with no lower neighbor is a sink",
        "done: flow accumulation shows the drainage network",
    ],
};

export default module;
