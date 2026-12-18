/**
 * largest-inscribed-rectangle.ts – Largest axis-aligned rectangle inside an
 * orthogonal polygon.
 *
 * The polygon is rasterized on its integer grid. For every cell row we keep a
 * histogram of how many consecutive inside cells stand above it, then run the
 * classic stack algorithm for the largest rectangle in that histogram. The
 * best rectangle over all rows is the largest inscribed axis-aligned
 * rectangle. On an orthogonal polygon with integer vertices this is exact.
 *
 * Complexity: time O(cells), space O(cols).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const CELL = 30;

const DEFAULT_POLYGON: Pt[] = [
    [0, 0],
    [6, 0],
    [6, 6],
    [4, 6],
    [4, 2],
    [2, 2],
    [2, 6],
    [0, 6],
];

function pointInPolygon(p: Pt, poly: Pt[]): boolean {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const a = poly[i];
        const b = poly[j];
        if (!a || !b) continue;
        if (a[1] > p[1] !== b[1] > p[1]) {
            const x = a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
            if (x > p[0]) inside = !inside;
        }
    }
    return inside;
}

interface HistResult {
    area: number;
    left: number;
    right: number;
    height: number;
}

function largestInHistogram(heights: number[]): HistResult {
    const stack: number[] = [];
    let best: HistResult = { area: 0, left: 0, right: 0, height: 0 };
    const n = heights.length;
    for (let i = 0; i <= n; i += 1) {
        const h = i < n ? (heights[i] ?? 0) : 0;
        while (stack.length > 0 && (heights[stack[stack.length - 1] ?? 0] ?? 0) > h) {
            const top = stack.pop();
            if (top === undefined) break;
            const height = heights[top] ?? 0;
            const left = stack.length > 0 ? (stack[stack.length - 1] ?? 0) + 1 : 0;
            const right = i - 1;
            const area = height * (right - left + 1);
            if (area > best.area) best = { area, left, right, height };
        }
        if (i < n) stack.push(i);
    }
    return best;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Pt[] } | null) ?? {};
    const polygon =
        Array.isArray(task.polygon) && task.polygon.length >= 3 ? task.polygon : DEFAULT_POLYGON;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of polygon) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
    }
    const cols = Math.max(1, Math.round(maxX - minX));
    const rows = Math.max(1, Math.round(maxY - minY));

    const inside: boolean[][] = [];
    for (let j = 0; j < rows; j += 1) {
        const row: boolean[] = [];
        for (let i = 0; i < cols; i += 1) {
            row.push(pointInPolygon([minX + i + 0.5, minY + j + 0.5], polygon));
        }
        inside.push(row);
    }

    let step = 0;
    const heights = new Array(cols).fill(0);
    let best: { area: number; x0: number; y0: number; x1: number; y1: number } = {
        area: 0,
        x0: minX,
        y0: minY,
        x1: minX,
        y1: minY,
    };

    const cellEntities = (row: number, rowBest: HistResult | null): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let j = 0; j < rows; j += 1) {
            for (let i = 0; i < cols; i += 1) {
                const isInside = inside[j]?.[i] ?? false;
                let state: EntityState = isInside ? "highlight" : "idle";
                if (j === row) state = isInside ? "comparing" : "unvisited";
                if (
                    rowBest &&
                    j >= row - rowBest.height + 1 &&
                    j <= row &&
                    i >= rowBest.left &&
                    i <= rowBest.right
                ) {
                    state = "active";
                }
                if (
                    best.area > 0 &&
                    minX + i >= best.x0 &&
                    minX + i < best.x1 &&
                    minY + j >= best.y0 &&
                    minY + j < best.y1
                ) {
                    state = "sorted";
                }
                out.push({
                    id: `cell-${j}-${i}`,
                    type: "cell",
                    label: isInside ? "1" : "",
                    value: isInside ? 1 : 0,
                    state,
                    x: i * CELL,
                    y: (rows - 1 - j) * CELL,
                    width: CELL - 1,
                    height: CELL - 1,
                    metadata: { row: j, col: i, inside: isInside, height: heights[i] ?? 0 },
                });
            }
        }
        return out;
    };

    const rectVisuals = (): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        if (best.area <= 0) return { entities: [], edges: [] };
        const px0 = (best.x0 - minX) * CELL;
        const px1 = (best.x1 - minX) * CELL;
        const py0 = (rows - (best.y1 - minY)) * CELL;
        const py1 = (rows - (best.y0 - minY)) * CELL;
        const corners: Array<[number, number]> = [
            [px0, py0],
            [px1, py0],
            [px1, py1],
            [px0, py1],
        ];
        const entities: VisualEntity[] = corners.map(([x, y], k) => ({
            id: `corner-${k}`,
            type: "node",
            label: "",
            value: [x, y],
            state: "pivot",
            x,
            y,
            width: 0,
            height: 0,
            metadata: { corner: k },
        }));
        const edges: VisualEdge[] = corners.map((_, k) => ({
            id: `corner-edge-${k}`,
            sourceId: `corner-${k}`,
            targetId: `corner-${(k + 1) % 4}`,
            label: "",
            state: "path",
            directed: false,
        }));
        return { entities, edges };
    };

    const frame = (
        line: number,
        description: string,
        row: number,
        rowBest: HistResult | null,
    ): VisualFrame => {
        const rect = rectVisuals();
        return {
            stepNumber: step,
            entities: [...cellEntities(row, rowBest), ...rect.entities],
            edges: rect.edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                rows,
                cols,
                minX,
                minY,
                bestArea: best.area,
                best: [best.x0, best.y0, best.x1, best.y1],
                heights: [...heights],
            },
        };
    };

    yield frame(0, "Rasterize the orthogonal polygon on its integer grid.", -1, null);
    step += 1;

    for (let j = 0; j < rows; j += 1) {
        yield frame(1, `Row ${j}: scan its ${cols} cells.`, j, null);
        step += 1;

        for (let i = 0; i < cols; i += 1) {
            heights[i] = (inside[j]?.[i] ?? false) ? (heights[i] ?? 0) + 1 : 0;
        }

        yield frame(2, `Row ${j}: update the histogram of inside runs.`, j, null);
        step += 1;

        const rowBest = largestInHistogram(heights);
        yield frame(
            3,
            `Row ${j}: tallest histogram rectangle spans columns ${rowBest.left} to ${rowBest.right} with area ${rowBest.area}.`,
            j,
            rowBest,
        );
        step += 1;

        if (rowBest.area > best.area) {
            best = {
                area: rowBest.area,
                x0: minX + rowBest.left,
                y0: minY + j - rowBest.height + 1,
                x1: minX + rowBest.right + 1,
                y1: minY + j + 1,
            };
            yield frame(4, `New best rectangle: area ${best.area}.`, j, rowBest);
            step += 1;
        }
    }

    yield frame(5, "All rows processed.", -1, null);
    step += 1;
    yield frame(6, `Done: the largest inscribed rectangle has area ${best.area}.`, -1, null);
}

const module: AlgorithmModule = {
    id: "largest-inscribed-rectangle",
    name: "Largest Inscribed Rectangle",
    category: "geometry",
    complexity: { time: "O(cells)", space: "O(cols)" },
    defaultInput: { polygon: DEFAULT_POLYGON },
    visualType: "graph",
    run,
    pseudocode: [
        "start: read an orthogonal polygon on an integer grid",
        "for each grid row from bottom to top",
        "  update the histogram: inside cells grow a bar, outside cells reset it",
        "  pop a stack to find the largest rectangle in this histogram",
        "  keep it if its area beats the best rectangle so far",
        "end for (continue with the next item)",
        "done: report the best inscribed rectangle and its area",
    ],
    education: {
        intuition:
            "Rasterizing an orthogonal polygon turns it into a binary grid. A rectangle of inside cells is exactly an all-ones submatrix. Sweeping row by row, the histogram of consecutive inside cells captures every rectangle whose bottom edge sits on the current row, and the stack algorithm finds the best one in linear time.",
        invariants: [
            "heights[i] is the number of consecutive inside cells directly above column i up to the current row.",
            "Every candidate returned by the stack is fully inside the polygon.",
            "The stored best area is the maximum over all rows processed so far.",
        ],
        correctness:
            "Any inscribed axis-aligned rectangle has a bottom row and a set of columns, and appears as a contiguous run of histogram bars at least as tall as the rectangle at that row. The stack algorithm examines every maximal such run, so it finds every candidate; taking the maximum over rows therefore returns the global optimum. Integer vertices make the unit-cell rasterization exact.",
        complexityRationale:
            "There are O(cells) bars in total and each is pushed and popped at most once, so all histogram scans together are linear. The histogram uses O(cols) space and the raster O(cells).",
        uses: [
            "Placing the largest label or legend inside a map region",
            "Maximal empty-space detection for layout",
            "Crop selection inside a mask",
        ],
        references: [
            "Freeman and Shapira, Determining the minimum-area encasing rectangle, CACM (1975)",
            "van Leeuwen, The largest rectangle in a histogram, a classic stack exercise",
        ],
        workedExample:
            "The U-shaped polygon has a 6 by 2 base, so the bottom two rows give a histogram of width 6 and the best rectangle has area 12; the 2 by 4 arms reach only 8 and cannot beat it.",
    },
};

export default module;
