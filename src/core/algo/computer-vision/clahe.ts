/**
 * clahe.ts – Contrast-Limited Adaptive Histogram Equalization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Plain histogram equalization is global: one dark corner drags the mapping
 * for the whole image. CLAHE splits the image into tiles, equalizes each tile
 * separately, and blends neighboring mappings by bilinear interpolation, so
 * contrast is improved locally.
 *
 * Equalizing small tiles amplifies noise, so each tile histogram is first
 * clipped at a limit and the removed mass is redistributed one unit at a time,
 * round-robin over the bins that still have room. The tile mapping is then the
 * normalized cumulative histogram:
 *
 *   map[v] = round( cdf[v] / tilePixels · (L - 1) )
 *
 * For a pixel, the four surrounding tile centers are bracketed on each axis and
 * their mappings are blended by bilinear weights before being applied.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H + tiles · L)
 *   Space: O(tiles · L) for the mappings
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The tile being processed is PINK (highlight).
 *   - The pixel being interpolated is YELLOW (comparing).
 *   - Written pixels are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every clipped bin is at most the clip limit.
 *   - Every output value lies in 0..L-1.
 *   - Interpolation is continuous across tile borders.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [0, 0, 1, 1, 5, 5, 6, 6],
    [0, 1, 1, 2, 5, 6, 6, 7],
    [1, 1, 2, 2, 6, 6, 7, 7],
    [1, 2, 2, 3, 6, 7, 7, 7],
    [2, 2, 3, 3, 4, 4, 5, 5],
    [2, 3, 3, 4, 4, 5, 5, 6],
    [3, 3, 4, 4, 5, 5, 6, 6],
    [3, 4, 4, 5, 5, 6, 6, 7],
];

const LEVELS = 8;
const CLIP_LIMIT = 3;
const TILES = 2;

/**
 * Build the grid cells for one frame.
 *
 * @param display The image shown in this frame.
 * @param states `row,col` → state overrides.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(display: Image, states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < display.length; row += 1) {
        const displayRow = display[row];
        if (!displayRow) {
            continue;
        }
        for (let col = 0; col < displayRow.length; col += 1) {
            const intensity = displayRow[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(intensity),
                value: intensity,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, intensity },
            });
        }
    }
    return cells;
}

/** Inclusive start and end index of tile `index` along an axis of `size`. */
function tileRange(index: number, tiles: number, size: number): [number, number] {
    const start = Math.floor((index * size) / tiles);
    const end = Math.floor(((index + 1) * size) / tiles) - 1;
    return [start, Math.max(start, end)];
}

/** Bracket a coordinate against ascending centers: returns lower, upper, weight. */
function bracket(position: number, centers: number[]): [number, number, number] {
    const last = centers.length - 1;
    if (last <= 0 || position <= (centers[0] ?? 0)) {
        return [0, 0, 0];
    }
    if (position >= (centers[last] ?? 0)) {
        return [last, last, 0];
    }
    let lower = 0;
    while (lower + 1 < centers.length && (centers[lower + 1] ?? 0) < position) {
        lower += 1;
    }
    const span = (centers[lower + 1] ?? 0) - (centers[lower] ?? 0);
    const weight = span > 0 ? (position - (centers[lower] ?? 0)) / span : 0;
    return [lower, lower + 1, weight];
}

/**
 * The CLAHE generator.
 *
 * @param input `{ image, clipLimit }` – grayscale image and clipping limit.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Image; clipLimit?: number } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image: Image = raw.map((row) =>
        Array.from({ length: cols }, (_, col) =>
            Math.max(0, Math.min(LEVELS - 1, Math.round(Number(row?.[col] ?? 0)))),
        ),
    );
    const rows = image.length;
    const tilesY = Math.min(TILES, rows);
    const tilesX = Math.min(TILES, cols);
    const clipLimit = Number.isFinite(task.clipLimit)
        ? Math.max(1, Math.trunc(Number(task.clipLimit)))
        : CLIP_LIMIT;

    const centersY = Array.from({ length: tilesY }, (_, ty) => {
        const [start, end] = tileRange(ty, tilesY, rows);
        return (start + end) / 2;
    });
    const centersX = Array.from({ length: tilesX }, (_, tx) => {
        const [start, end] = tileRange(tx, tilesX, cols);
        return (start + end) / 2;
    });

    const mappings: number[][][] = Array.from({ length: tilesY }, () =>
        Array.from({ length: tilesX }, () => new Array<number>(LEVELS).fill(0)),
    );
    const output: Image = image.map((row) => [...row]);
    const written = new Map<string, EntityState>();

    let step = 0;
    const emit = (
        line: number,
        description: string,
        display: Image,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, levels: LEVELS, tilesY, tilesX, clipLimit, ...extra },
    });

    yield emit(
        0,
        `Split the ${cols}×${rows} image into ${tilesX}×${tilesY} tiles; ${LEVELS} levels, clip limit ${clipLimit}.`,
        image,
    );

    for (let ty = 0; ty < tilesY; ty += 1) {
        for (let tx = 0; tx < tilesX; tx += 1) {
            const [r0, r1] = tileRange(ty, tilesY, rows);
            const [c0, c1] = tileRange(tx, tilesX, cols);
            const tileStates = new Map<string, EntityState>();
            for (let r = r0; r <= r1; r += 1) {
                for (let c = c0; c <= c1; c += 1) {
                    tileStates.set(`${r},${c}`, "highlight");
                }
            }
            yield emit(1, `Process tile (${ty}, ${tx}): rows ${r0}..${r1}, columns ${c0}..${c1}.`, image, tileStates, {
                tileRow: ty,
                tileCol: tx,
            });

            const histogram = new Array<number>(LEVELS).fill(0);
            let pixels = 0;
            for (let r = r0; r <= r1; r += 1) {
                for (let c = c0; c <= c1; c += 1) {
                    const value = image[r]?.[c] ?? 0;
                    histogram[value] = (histogram[value] ?? 0) + 1;
                    pixels += 1;
                }
            }
            yield emit(2, `Histogram: [${histogram.join(", ")}] over ${pixels} pixels.`, image, tileStates, {
                tileRow: ty,
                tileCol: tx,
                pixels,
            });

            let excess = 0;
            for (let v = 0; v < LEVELS; v += 1) {
                const count = histogram[v] ?? 0;
                if (count > clipLimit) {
                    excess += count - clipLimit;
                    histogram[v] = clipLimit;
                }
            }
            let cursor = 0;
            while (excess > 0) {
                if ((histogram[cursor] ?? 0) < clipLimit) {
                    histogram[cursor] = (histogram[cursor] ?? 0) + 1;
                    excess -= 1;
                }
                cursor = (cursor + 1) % LEVELS;
                if (cursor === 0 && histogram.every((count) => count >= clipLimit)) {
                    break;
                }
            }
            yield emit(3, `Clip and redistribute: [${histogram.join(", ")}].`, image, tileStates, {
                tileRow: ty,
                tileCol: tx,
            });

            let cumulative = 0;
            for (let v = 0; v < LEVELS; v += 1) {
                cumulative += histogram[v] ?? 0;
                mappings[ty]![tx]![v] = Math.round((cumulative / Math.max(1, pixels)) * (LEVELS - 1));
            }
            yield emit(4, `Mapping: [${mappings[ty]![tx]!.join(", ")}].`, image, tileStates, {
                tileRow: ty,
                tileCol: tx,
            });
        }
    }

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const value = image[r]?.[c] ?? 0;
            const [y0, y1, wy] = bracket(r, centersY);
            const [x0, x1, wx] = bracket(c, centersX);
            const states = new Map(written);
            states.set(`${r},${c}`, "comparing");
            const centerStates = new Map(states);
            for (const [cy, cx] of [
                [y0, x0],
                [y0, x1],
                [y1, x0],
                [y1, x1],
            ] as Array<[number, number]>) {
                centerStates.set(
                    `${Math.round(centersY[cy] ?? 0)},${Math.round(centersX[cx] ?? 0)}`,
                    "visited",
                );
            }

            yield emit(5, `Interpolate the mapping for pixel (${r}, ${c}) with value ${value}.`, output, centerStates, {
                row: r,
                col: c,
                value,
            });

            const top =
                (1 - wx) * (mappings[y0]?.[x0]?.[value] ?? 0) +
                wx * (mappings[y0]?.[x1]?.[value] ?? 0);
            const bottom =
                (1 - wx) * (mappings[y1]?.[x0]?.[value] ?? 0) +
                wx * (mappings[y1]?.[x1]?.[value] ?? 0);
            const blended = (1 - wy) * top + wy * bottom;
            yield emit(
                6,
                `Weights (${wy.toFixed(3)}, ${wx.toFixed(3)}); blended mapping ${blended.toFixed(3)}.`,
                output,
                centerStates,
                { row: r, col: c, value, blended },
            );

            const mapped = Math.max(0, Math.min(LEVELS - 1, Math.round(blended)));
            output[r]![c] = mapped;
            written.set(`${r},${c}`, "sorted");
            yield emit(7, `Write ${value} → ${mapped} at (${r}, ${c}).`, output, new Map(written), {
                row: r,
                col: c,
                value,
                mapped,
            });
        }
    }

    yield emit(8, "Done: local contrast is enhanced without amplifying noise.", output, new Map(written));
}

/** The CLAHE module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Global equalization uses one curve for the whole picture, so a dark region and a bright region fight over the same mapping. CLAHE gives every tile its own curve and then blends the curves smoothly, so each neighborhood is stretched relative to itself. Clipping the tile histogram keeps a nearly uniform tile from turning its few noise values into huge output bands.",
        invariants: [
            "No clipped histogram bin exceeds the clip limit.",
            "Each tile mapping is monotone and lies in 0..L-1.",
            "The interpolated mapping is continuous across tile boundaries because the weights vary continuously.",
        ],
        correctness:
            "Within one tile, the cumulative histogram divided by the pixel count is a proportion that rises from 0 to 1, so scaling it to L-1 yields a monotone equalizing map. Clipping caps how much any single level can contribute, which bounds the slope of that map and therefore the noise amplification. Between tiles, bilinear interpolation is a convex combination of the four surrounding maps, so the result stays inside their range and changes continuously as a pixel crosses a boundary. Applying the blended map to the pixel value is exactly the per-tile rule in the limit where the weights collapse to one tile.",
        complexityRationale:
            "Building every tile histogram and mapping touches each pixel once plus L bins per tile. The interpolation pass is another constant-time computation per pixel. Space is dominated by the mappings, tiles·L numbers.",
        uses: [
            "Medical imaging such as chest X-rays and retinal scans",
            "Underwater and surveillance footage enhancement",
            "Preprocessing for detection and segmentation in uneven lighting",
        ],
        references: [
            "Zuiderveld, K., 'Contrast limited adaptive histogram equalization', Graphics Gems IV, 1994",
            "Pizer, S. et al., 'Adaptive histogram equalization and its variations', Computer Vision, Graphics, and Image Processing 39 (1987)",
            "Szeliski, R., Computer Vision: Algorithms and Applications, Springer",
        ],
        workedExample:
            "Take one 4×4 tile with 16 pixels all at level 0 and clip limit 3. Clipping leaves [3,0,0,0,0,0,0,0] with an excess of 13, which is redistributed round-robin to [3,2,2,2,2,2,2,1]. The cumulative counts are [3,5,7,9,11,13,15,16] over 16 pixels, so the mapping is round(cdf/16·7) = [1,2,3,4,5,6,7,7]. A flat tile is therefore spread across the range instead of collapsing to one output level, which is the deliberate trade-off CLAHE makes by clipping.",
    },

    id: "clahe",
    name: "Contrast-Limited Adaptive Histogram Equalization",
    category: "computer-vision",
    complexity: { time: "O(W·H + tiles·L)", space: "O(tiles·L)" },
    defaultInput: { image: DEFAULT_IMAGE, clipLimit: CLIP_LIMIT },
    visualType: "grid",
    run,
    pseudocode: [
        "split the image into tiles",
        "for each tile",
        "build its histogram over L levels",
        "clip each bin at the limit and redistribute the excess",
        "map <- normalized cumulative histogram",
        "for each pixel",
        "interpolate the mappings of the four nearest tile centers",
        "output[p] <- round(interpolated map of input[p])",
        "done: local contrast enhanced without amplifying noise",
    ],
};

export default module;
