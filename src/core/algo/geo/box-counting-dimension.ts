/**
 * box-counting-dimension.ts – Box-counting (Minkowski–Bouligand) dimension
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cover a point set with a grid of box size 1/2^k and count the boxes that
 * contain at least one point, N(k). For a fractal, N(k) grows like (2^k)^D, so
 * a least-squares line through log N(k) against log 2^k has slope D, the
 * box-counting dimension. For a filled shape D equals its topological
 * dimension; for a fractal it is fractional.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N · levels) – every point is binned once per scale
 *   Space: O(N + 4^levels) for the points and the finest grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are BLUE nodes on the first frame (active).
 *   - Occupied boxes are GREEN cells (sorted); empty boxes stay GRAY.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - N(k) is nondecreasing in k.
 *   - The estimate is unchanged by scaling or translating the point set.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const LEVELS = 5;
const POINT_LEVELS = 6;

/** Deterministic Sierpinski lattice: keep (i, j) when no bit is set in both. */
function sierpinskiPoints(levels: number): Pt[] {
    const n = 1 << levels;
    const points: Pt[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if ((i & j) === 0) points.push([i / n, j / n]);
        }
    }
    return points;
}

function pointNodes(points: Pt[]): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: "",
        value: [x, y],
        state: "active" as const,
        x: x * 400,
        y: -y * 400,
        width: 0,
        height: 0,
        metadata: { index, x, y },
    }));
}

function boxCells(boxes: number, counts: Map<string, number>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < boxes; row += 1) {
        for (let col = 0; col < boxes; col += 1) {
            const count = counts.get(`${row},${col}`) ?? 0;
            cells.push({
                id: `box-${row}-${col}`,
                type: "cell" as const,
                label: count > 0 ? String(count) : "",
                value: count,
                state: count > 0 ? "sorted" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, count },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points: Pt[] =
        Array.isArray(task.points) && task.points.length > 0 ? task.points : sierpinskiPoints(POINT_LEVELS);

    let step = 0;

    yield {
        stepNumber: step,
        entities: pointNodes(points),
        edges: [],
        description: `Normalized ${points.length} points into the unit square.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { pointCount: points.length },
    };
    step += 1;

    const samplesK: number[] = [];
    const samplesLogN: number[] = [];
    let lastCells: VisualEntity[] = [];
    let lastBoxes = 1;

    for (let k = 1; k <= LEVELS; k += 1) {
        const boxes = 1 << k;
        const counts = new Map<string, number>();
        for (const [x, y] of points) {
            const row = Math.min(boxes - 1, Math.max(0, Math.floor(y * boxes)));
            const col = Math.min(boxes - 1, Math.max(0, Math.floor(x * boxes)));
            const key = `${row},${col}`;
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const cells = boxCells(boxes, counts);
        lastCells = cells;
        lastBoxes = boxes;

        yield {
            stepNumber: step,
            entities: cells.map((cell) => ({ ...cell, state: "unvisited" as const })),
            edges: [],
            description: `Level ${k}: overlaid a ${boxes}×${boxes} grid of boxes of side 1/${boxes}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { level: k, boxes },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: cells,
            edges: [],
            description: `Marked every box that contains at least one point.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { level: k, boxes },
        };
        step += 1;

        samplesK.push(k);
        samplesLogN.push(Math.log(counts.size));

        yield {
            stepNumber: step,
            entities: cells,
            edges: [],
            description: `Counted N(${k}) = ${counts.size} occupied boxes.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { level: k, boxes, occupied: counts.size },
        };
        step += 1;
    }

    const n = samplesK.length;
    const xs = samplesK.map((k) => k * Math.log(2));
    const meanX = xs.reduce((a, b) => a + b, 0) / n;
    const meanY = samplesLogN.reduce((a, b) => a + b, 0) / n;
    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < n; i += 1) {
        const dx = (xs[i] ?? 0) - meanX;
        const dy = (samplesLogN[i] ?? 0) - meanY;
        numerator += dx * dy;
        denominator += dx * dx;
    }
    const slope = denominator === 0 ? 0 : numerator / denominator;

    yield {
        stepNumber: step,
        entities: lastCells,
        edges: [],
        description: `Least-squares fit of log N against log 2^k through ${n} samples.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { levels: samplesK, logN: samplesLogN, boxes: lastBoxes },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: lastCells,
        edges: [],
        description: `The fitted slope is ${slope.toFixed(4)}, the box-counting dimension.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { dimension: slope, boxes: lastBoxes },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: lastCells,
        edges: [],
        description: `Done: estimated fractal dimension ${slope.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { dimension: slope, boxes: lastBoxes },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Measure a shape by covering it with boxes of side s and counting how many boxes are needed. A curve needs about 1/s boxes, a filled area about 1/s², and a fractal needs 1/s^D for a fractional D. Plotting log N against log(1/s) turns that power law into a line whose slope is the dimension.",
        invariants: [
            "The occupied-box count never decreases as the boxes get smaller.",
            "A box is counted once no matter how many points fall inside it.",
            "The slope is unchanged by uniformly scaling or translating the point set."
        ],
        correctness:
            "For the Sierpinski gasket the self-similar construction leaves exactly 3 occupied boxes out of 4 at every level, so N(k) = 3^k. Therefore log N = k log 3 and log 2^k = k log 2, and the least-squares slope through these points is exactly log 3 / log 2. The computation follows the definition directly: bin every point, deduplicate by box index, and regress the logarithms.",
        complexityRationale:
            "Each of the N points is binned once per level, so the counting costs O(N · levels). The finest grid has 4^levels cells and the point list has N entries, giving O(N + 4^levels) space. The regression is O(levels).",
        uses: [
            "Characterizing coastlines, clouds, and other natural fractals",
            "Measuring the roughness of an image segmentation boundary",
            "Estimating the dimension of a strange attractor from samples"
        ],
        references: [
            "Mandelbrot, The Fractal Geometry of Nature, 1982",
            "Falconer, Fractal Geometry: Mathematical Foundations and Applications, Chapter 3"
        ],
        workedExample:
            "The Sierpinski gasket keeps three of every four sub-triangles. At level 1 it occupies 3 boxes, at level 2 it occupies 9, and at level 3 it occupies 27. The points (log 2, log 3), (2 log 2, 2 log 3), (3 log 2, 3 log 3) lie on a line of slope log 3 / log 2 ≈ 1.585."
    },

    id: "box-counting-dimension",
    name: "Box-Counting Dimension",
    category: "geometry",
    complexity: { time: "O(N · levels)", space: "O(N + 4^levels)" },
    defaultInput: { points: sierpinskiPoints(POINT_LEVELS) },
    visualType: "grid",
    run,
    pseudocode: [
        "normalize the points into a unit square",
        "for each level k, overlay a grid of 2^k by 2^k boxes",
        "mark every box that contains at least one point",
        "count the occupied boxes N(k)",
        "least-squares fit log N(k) against log 2^k",
        "the slope of the fit estimates the fractal dimension",
        "done: report the estimated dimension",
    ],
};

export default module;
