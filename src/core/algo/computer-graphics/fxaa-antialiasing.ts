/**
 * fxaa-antialiasing.ts – FXAA-Style Edge Antialiasing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A fast, post-process antialiasing pass. For every pixel it measures local
 * contrast as max − min over the 3×3 neighborhood. Flat pixels (low contrast)
 * are left alone; edge pixels are blended with their neighbors along the
 * dominant edge direction, chosen by comparing horizontal and vertical
 * contrast. This is a simplified FXAA: no search for the exact edge endpoint,
 * just local contrast and a directional average.
 *
 *   contrast = max(3×3) − min(3×3)
 *   hl = |left − right|,  vl = |up − down|
 *   out = (n1 + 2·p + n2) / 4  along the stronger axis
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H) – a constant-size neighborhood per pixel
 *   Space: O(W · H) for the filtered image
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell is one pixel; its label is the filtered intensity.
 *   - The row being processed is BLUE (comparing).
 *   - Edge pixels that were blended are PINK (active).
 *   - Pixels kept unchanged are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Flat regions are reproduced exactly.
 *   - Every output stays inside the local 3×3 min/max range.
 *   - Blending never increases the local contrast it was meant to reduce.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface FxaaInput {
    image?: number[][];
    threshold?: number;
}

interface PixelPlan {
    contrast: number;
    edge: boolean;
}

function clampIndex(value: number, limit: number): number {
    return Math.min(limit - 1, Math.max(0, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FxaaInput | null) ?? {};
    const source: number[][] = (
        task.image ?? [
            [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
            [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
            [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
            [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
            [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
            [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
            [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
            [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
        ]
    ).map((line) => line.map(Number));
    const threshold = Number.isFinite(task.threshold) ? (task.threshold as number) : 0.2;
    const rows = source.length;
    const cols = source[0]?.length ?? 0;
    const output: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    let step = 0;

    const makeCells = (states: Map<string, EntityState>): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const value = output[row]?.[col] ?? -1;
                const known = value >= 0;
                cells.push({
                    id: `px-${row}-${col}`,
                    type: "cell",
                    label: known ? value.toFixed(2) : "·",
                    value: known ? value : 0,
                    state: states.get(`${row},${col}`) ?? (known ? "sorted" : "unvisited"),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return cells;
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows,
            cols,
            threshold,
            output: output.map((line) => line.map((v) => (v >= 0 ? Number(v.toFixed(6)) : -1))),
            ...meta,
        },
    });

    yield emit("Load the grayscale image; each pixel's luminance is its value.", 0, new Map(), {
        pixels: rows * cols,
    });

    for (let row = 0; row < rows; row += 1) {
        const rowStates = new Map<string, EntityState>();
        for (let col = 0; col < cols; col += 1) rowStates.set(`${row},${col}`, "comparing");

        yield emit(`Process row ${row}.`, 1, rowStates, { row });

        const plans: PixelPlan[] = [];
        for (let col = 0; col < cols; col += 1) {
            let lo = Infinity;
            let hi = -Infinity;
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    const value = source[clampIndex(row + dr, rows)]![clampIndex(col + dc, cols)]!;
                    lo = Math.min(lo, value);
                    hi = Math.max(hi, value);
                }
            }
            const contrast = hi - lo;
            plans.push({ contrast, edge: contrast >= threshold });
        }

        yield emit(
            `Row ${row}: 3×3 contrast = [${plans.map((p) => p.contrast.toFixed(2)).join(", ")}].`,
            2,
            rowStates,
            { row, contrasts: plans.map((p) => Number(p.contrast.toFixed(4))) },
        );

        const flatCols = plans.map((p, col) => (p.edge ? -1 : col)).filter((col) => col >= 0);
        if (flatCols.length > 0) {
            for (const col of flatCols) output[row]![col] = source[row]![col]!;
            yield emit(
                `Row ${row}: ${flatCols.length} low-contrast pixels are kept unchanged.`,
                3,
                new Map(flatCols.map((col) => [`${row},${col}`, "sorted" as EntityState])),
                { row, flat: flatCols.length },
            );
        }

        const edgeCols = plans.map((p, col) => (p.edge ? col : -1)).filter((col) => col >= 0);
        if (edgeCols.length > 0) {
            yield emit(
                `Row ${row}: ${edgeCols.length} pixels sit on an edge – compare horizontal and vertical contrast.`,
                3,
                new Map(edgeCols.map((col) => [`${row},${col}`, "comparing" as EntityState])),
                { row, edges: edgeCols.length },
            );

            const blended = new Map<string, EntityState>();
            for (const col of edgeCols) {
                const center = source[row]![col]!;
                const left = source[row]![clampIndex(col - 1, cols)]!;
                const right = source[row]![clampIndex(col + 1, cols)]!;
                const up = source[clampIndex(row - 1, rows)]![col]!;
                const down = source[clampIndex(row + 1, rows)]![col]!;
                const horizontal = Math.abs(left - right);
                const vertical = Math.abs(up - down);
                const value =
                    horizontal >= vertical
                        ? (left + 2 * center + right) / 4
                        : (up + 2 * center + down) / 4;
                output[row]![col] = value;
                blended.set(`${row},${col}`, "active");
            }
            yield emit(
                `Row ${row}: blend along the stronger axis and write ${edgeCols.length} filtered pixels.`,
                4,
                blended,
                { row, blended: edgeCols.length },
            );
        }
    }

    yield emit("Return the antialiased image.", 5, new Map(), {
        changed: output.reduce(
            (sum, line, row) =>
                sum +
                line.filter((value, col) => Math.abs(value - (source[row]?.[col] ?? value)) > 1e-12)
                    .length,
            0,
        ),
    });
}

const module: AlgorithmModule = {
    id: "fxaa-antialiasing",
    name: "FXAA Antialiasing",
    category: "computer-graphics",
    complexity: { time: "O(W·H)", space: "O(W·H)" },
    defaultInput: {
        threshold: 0.2,
        image: [
            [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
            [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
            [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
            [0.1, 0.1, 0.1, 0.1, 0.8, 0.8, 0.8, 0.8],
            [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
            [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
            [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
            [0.8, 0.8, 0.8, 0.8, 0.1, 0.1, 0.1, 0.1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "load the image and compute per-pixel luminance",
        "for each pixel",
        "find the min and max luminance in its 3×3 neighborhood",
        "if the local contrast is below the threshold keep the pixel, otherwise compare horizontal and vertical contrast",
        "blend the pixel along the stronger edge direction",
        "return the antialiased image",
    ],
    education: {
        intuition:
            "Aliasing shows up as stair steps where a geometric edge cuts through pixels. FXAA does not know or care about geometry: it looks for pixels whose neighborhood has high contrast, guesses the edge direction from the neighbors, and averages across that edge. One cheap pass smooths every jagged silhouette in the frame.",
        invariants: [
            "Pixels with 3×3 contrast below the threshold are copied verbatim.",
            "Each output is a convex combination of pixels from the local neighborhood.",
            "The filtered image keeps the same dimensions as the input.",
        ],
        correctness:
            "A flat pixel is surrounded by nearly equal values, so copying it changes nothing. On an edge the horizontal and vertical contrasts measure how fast the image changes along each axis; the larger one is the direction across the edge, and averaging the center with its two neighbors on that axis pulls the value toward the local mean. Because the result is a weighted average with weights 1/4, 1/2, 1/4, it cannot leave the interval spanned by those three samples, so overshoot is impossible.",
        complexityRationale:
            "Each pixel inspects a fixed 3×3 window and performs a constant number of arithmetic operations, so the work is proportional to the pixel count. The output buffer is the same size as the input.",
        uses: [
            "Real-time post-processing in games",
            "Smoothing rendered UI and text edges",
            "Cheap antialiasing when MSAA is too expensive",
        ],
        references: [
            "Lottes, 'FXAA', NVIDIA white paper, 2009",
            "Reshetov, 'Morphological Antialiasing', HPG 2009",
            "Akenine-Möller, Haines, and Hoffman, Real-Time Rendering",
        ],
        workedExample:
            "Take the row 0.1, 0.1, 0.8 with the center on the edge. The 3×3 contrast is about 0.7, well above 0.2. Horizontal contrast |0.1 − 0.8| = 0.7 beats vertical contrast 0, so the output is (0.1 + 2·0.8 + 0.8)/4 = 0.625. The hard step 0.1 → 0.8 becomes 0.1 → 0.625, a gentler transition.",
    },
};

export default module;
