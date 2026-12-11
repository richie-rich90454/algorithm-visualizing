/**
 * histogram-equalization.ts – Global Histogram Equalization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Histogram equalization spreads intensities over the full range using their
 * cumulative distribution. With h the histogram, N the pixel count, L the
 * number of levels, and cdf_min the smallest nonzero cumulative count:
 *
 *   T[v] = round( (cdf[v] - cdf_min) / (N - cdf_min) · (L - 1) )
 *   output[p] = T[input[p]]
 *
 * Levels that occur often receive a wide output band, so flat, low-contrast
 * images gain separation. T is monotone, so the ordering of intensities is
 * preserved.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H + L)
 *   Space: O(L) for the histogram, cumulative counts, and mapping
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Pixels of the level being processed are BLUE (visited).
 *   - The pixel being remapped is YELLOW (comparing).
 *   - Remapped pixels are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - T is monotone non-decreasing.
 *   - A flat image maps entirely to 0 because N - cdf_min is zero.
 *   - The output range is at most 0..L-1.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [1, 1, 2, 2, 3],
    [1, 2, 2, 3, 3],
    [2, 2, 3, 3, 4],
    [2, 3, 3, 4, 4],
    [3, 3, 4, 4, 5],
];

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

/**
 * The histogram equalization generator.
 *
 * @param input `{ image }` – a rectangular grayscale image.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Image } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image: Image = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => Math.max(0, Math.round(Number(row?.[col] ?? 0)))),
    );
    const rows = image.length;
    const values = image.flat();
    const total = Math.max(1, values.length);
    const maxVal = values.reduce((high, value) => Math.max(high, value), 0);
    const levels = maxVal + 1;

    const output: Image = image.map((row) => [...row]);
    let step = 0;
    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        display: Image = image,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, levels, pixels: total, ...extra },
    });

    yield emit(0, `Build the histogram of a ${cols}×${rows} image with ${levels} levels.`);

    const histogram = new Array<number>(levels).fill(0);
    for (const value of values) {
        histogram[value] = (histogram[value] ?? 0) + 1;
    }

    for (let v = 0; v < levels; v += 1) {
        const levelStates = new Map<string, EntityState>();
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                if ((image[r]?.[c] ?? 0) === v) {
                    levelStates.set(`${r},${c}`, "visited");
                }
            }
        }
        yield emit(1, `Level ${v} occurs ${histogram[v] ?? 0} time(s).`, levelStates, image, {
            level: v,
            count: histogram[v] ?? 0,
        });
    }

    const cdf = new Array<number>(levels).fill(0);
    let running = 0;
    for (let v = 0; v < levels; v += 1) {
        running += histogram[v] ?? 0;
        cdf[v] = running;
        yield emit(2, `Cumulative count up to level ${v}: ${running}.`, new Map(), image, {
            level: v,
            cdf: running,
        });
    }

    const cdfMin = cdf.find((value) => value > 0) ?? 0;
    yield emit(3, `Smallest nonzero cumulative count: cdf_min = ${cdfMin}.`, new Map(), image, { cdfMin });

    const denominator = Math.max(1, total - cdfMin);
    const mapping = new Array<number>(levels).fill(0);
    for (let v = 0; v < levels; v += 1) {
        mapping[v] = Math.round((((cdf[v] ?? 0) - cdfMin) / denominator) * (levels - 1));
        yield emit(
            4,
            `Map level ${v}: round((${cdf[v] ?? 0} - ${cdfMin}) / ${denominator} · ${levels - 1}) = ${mapping[v]}.`,
            new Map(),
            image,
            { level: v, mapped: mapping[v] ?? 0 },
        );
    }

    yield emit(5, "Apply the mapping to every pixel.", new Map(), image);

    const written = new Map<string, EntityState>();
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const source = image[r]?.[c] ?? 0;
            const mapped = mapping[source] ?? 0;
            output[r]![c] = mapped;
            written.set(`${r},${c}`, "sorted");
            const active = new Map(written);
            active.set(`${r},${c}`, "comparing");
            yield emit(
                6,
                `Pixel (${r}, ${c}): ${source} → ${mapped}.`,
                active,
                output,
                { row: r, col: c, source, mapped },
            );
        }
    }

    yield emit(7, "Done: intensities now spread across the full range.", written, output);
}

/** The histogram equalization module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A histogram tells you how many pixels sit at each brightness. Equalization turns that count into a remapping: a level that many pixels share is stretched over a wide output band, while a rare level gets a narrow one. The result uses the whole range and looks more contrasty, because the output is a monotone function of the input.",
        invariants: [
            "The mapping T is monotone non-decreasing.",
            "The cumulative count never decreases as the level grows.",
            "Every output value lies between 0 and L-1.",
        ],
        correctness:
            "The cumulative count cdf[v] is the number of pixels at or below v, so (cdf[v] - cdf_min) / (N - cdf_min) is a proportion in [0, 1] that reaches 0 at the darkest present level and 1 at the brightest. Scaling by L-1 and rounding maps that proportion onto the available levels. Because cdf is non-decreasing, T is non-decreasing, so distinct input levels never cross in the output and the relative order of pixels is preserved.",
        complexityRationale:
            "One pass fills the histogram, one pass builds the cumulative counts, and one pass applies the mapping, each over at most W·H pixels or L levels. Only three arrays of size L are stored, so space is O(L).",
        uses: [
            "Medical and satellite image preprocessing",
            "Contrast normalization before edge detection or OCR",
            "Low-light photo enhancement",
        ],
        references: [
            "Gonzalez, R. and Woods, R., Digital Image Processing, Chapter 3",
            "Hummel, R., 'Image enhancement by histogram transformation', Computer Graphics and Image Processing 6 (1977)",
            "Szeliski, R., Computer Vision: Algorithms and Applications, Springer",
        ],
        workedExample:
            "For 16 pixels with 8 levels and counts h = [4,4,4,4,0,0,0,0], the cumulative counts are [4,8,12,16,...]. With cdf_min = 4 and N = 16 the mapping is round((cdf - 4) / 12 · 7): level 0 → 0, level 1 → 2, level 2 → 5, level 3 → 7. Four input levels that were crowded at the bottom now span the whole range.",
    },

    id: "histogram-equalization",
    name: "Histogram Equalization",
    category: "computer-vision",
    complexity: { time: "O(W·H + L)", space: "O(L)" },
    defaultInput: { image: DEFAULT_IMAGE },
    visualType: "grid",
    run,
    pseudocode: [
        "build the intensity histogram h",
        "for each level v",
        "cdf[v] <- cdf[v-1] + h[v]",
        "let cdf_min be the smallest nonzero cdf",
        "T[v] <- round((cdf[v] - cdf_min) / (N - cdf_min) · (L - 1))",
        "for each pixel p",
        "output[p] <- T[input[p]]",
        "done: intensities now span the full range",
    ],
};

export default module;
