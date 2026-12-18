/**
 * bresenham-line-rasterization.ts – Bresenham's integer line algorithm.
 * Default (0,0)→(5,3) yields 6 pixels: (0,0),(1,1),(2,1),(3,2),(4,2),(5,3).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function node(id: string, x: number, y: number, label: string, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [x, y],
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { from?: [number, number]; to?: [number, number] } | null) ?? {};
    const from: [number, number] = [task.from?.[0] ?? 0, task.from?.[1] ?? 0];
    const to: [number, number] = [task.to?.[0] ?? 5, task.to?.[1] ?? 3];
    let step = 0;
    let [x0, y0] = from;
    const [x1, y1] = to;
    const dx = Math.abs(x1 - x0),
        dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1,
        sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    const pixels: Array<[number, number]> = [];
    let guard = 0;
    for (;;) {
        pixels.push([x0, y0]);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
            err -= dy;
            x0 += sx;
        }
        if (e2 < dx) {
            err += dx;
            y0 += sy;
        }
        if (++guard > 500) break;
    }
    if (pixels.length === 0) {
        yield {
            stepNumber: step,
            entities: [node("o", 0, 0, "∅", "idle")],
            edges: [],
            description: "Empty segment – nothing to rasterize.",
            codeLineNumber: 0,
            layout: "point",
            meta: { pixels: [] },
        };
        return;
    }
    yield {
        stepNumber: step,
        entities: [
            node("a", from[0], from[1], "from", "highlight"),
            node("b", to[0], to[1], "to", "highlight"),
        ],
        edges: [],
        description: `Rasterizing (${from})→(${to}) with integer error term.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { from, to },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [
            node("a", from[0], from[1], "from", "highlight"),
            node("b", to[0], to[1], "to", "highlight"),
        ],
        edges: [],
        description: `The integer error term decides when y steps and by how much the error is corrected.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { from, to, dx, dy },
    };
    step += 1;
    const per = Math.max(1, Math.ceil(pixels.length / 4));
    for (let k = 0; k < pixels.length; k += per) {
        const chunk = pixels.slice(0, Math.min(k + per, pixels.length));
        yield {
            stepNumber: step,
            entities: chunk.map(([x, y], i) =>
                node(`px-${i}`, x, y, "", i === chunk.length - 1 ? "comparing" : "sorted"),
            ),
            edges: [],
            description: `Pixel ${Math.min(k + per, pixels.length)}/${pixels.length}: (${chunk[chunk.length - 1]}) lit.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { pixel: Math.min(k + per, pixels.length), total: pixels.length },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: chunk.map(([x, y], i) =>
                node(`px-${i}`, x, y, "", i === chunk.length - 1 ? "comparing" : "sorted"),
            ),
            edges: [],
            description: `Advance x toward ${x1} and repeat the error test.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { pixel: Math.min(k + per, pixels.length), total: pixels.length },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: pixels.map(([x, y], i) => node(`px-${i}`, x, y, "", "sorted")),
        edges: [],
        description: `Done: ${pixels.length} pixels, 8-connected staircase.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { pixels: pixels.map(([x, y]) => `${x},${y}`) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Bresenham's algorithm draws a straight line on a pixel grid using only integer arithmetic. It steps one pixel at a time along the axis with the larger span and carries an error accumulator that decides when to step in the other axis. There is no floating point slope and no rounding of a computed y value.",
        invariants: [
            "The chosen pixel is the closest grid point to the ideal line at the current column.",
            "The error term stays within a bounded integer range, often held as 2*error - dy.",
            "Every iteration advances exactly one pixel along the dominant axis.",
        ],
        correctness:
            "At each column the two candidate pixels straddle the true line, and the sign of the error tells which one is nearer. Updating the error by the constant slope numerator preserves that comparison from step to step. Choosing the nearer pixel at every column therefore reproduces the rounding of the ideal line, producing a straight one-pixel-wide raster line.",
        complexityRationale:
            "The loop runs once per column, so time is O(dx) where dx is the larger coordinate difference, which is also the number of pixels emitted. Only a few integer variables are kept, so auxiliary space is O(1).",
        uses: [
            "Drawing lines in raster graphics and game engines",
            "Plotting discrete trajectories on a display grid",
            "Hardware line drawing in plotters and early GPUs",
        ],
        references: [
            "Bresenham, Algorithm for Computer Control of a Digital Plotter, IBM Systems Journal 4 (1965)",
            "Foley et al., Computer Graphics: Principles and Practice, Chapter 3",
        ],
        workedExample:
            "From (0,0) to (5,3), dx = 5 and dy = 3. Starting with error 0, add dy each column and subtract dx whenever the error passes the halfway point, which yields pixels (0,0), (1,1), (2,1), (3,2), (4,2), (5,3), six in total.",
    },

    id: "bresenham-line-rasterization",
    name: "Bresenham Line Rasterization",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { from: [0, 0], to: [5, 3] },
    visualType: "graph",
    run,
    pseudocode: [
        "start at pixel (x0,y0) with an integer error term of zero",
        "at each step: light the current pixel",
        "when the error drifts past threshold: step y and correct the error",
        "advance x toward x1 and repeat the error test",
        "done: lit pixels form the 8-connected staircase segment",
    ],
};

export default module;
