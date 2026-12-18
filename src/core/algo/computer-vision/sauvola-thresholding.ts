/**
 * sauvola-thresholding.ts - Sauvola Adaptive Thresholding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Global thresholding fails when the lighting varies across a page: a single
 * cutoff that works in the bright corner binarizes the shadowed one to solid
 * black. Sauvola's method chooses a threshold per pixel from the local mean m
 * and local standard deviation s of a window around it:
 *
 *   T = m * (1 + k * (s / R - 1))
 *
 * R is the dynamic range of the standard deviation (128 for 8-bit gray), and k
 * (typically 0.2 to 0.5) sets how strongly the deviation raises the threshold.
 * In a flat region s is near zero, so T drops below m and the region stays
 * background; on an edge s is large, so T rises toward m and thin dark strokes
 * survive. The result is binarization that follows the local contrast.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W * H * w^2) for a W by H image and a w by w window
 *   Space: O(W * H) for the threshold map, the binary image, and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per pixel; its label is the intensity before the pixel is
 *     classified and the binary decision afterward.
 *   - The pixel being processed is YELLOW (comparing); its window is PINK
 *     (highlight); classified pixels are BLUE (visited) or GREEN (sorted when
 *     foreground).
 *   - meta carries the threshold map, the binary image, and the foreground
 *     count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    image?: number[][];
    window?: number;
    k?: number;
    R?: number;
}

const DEFAULT_IMAGE: number[][] = [
    [20, 20, 20, 20, 220, 220, 220, 220],
    [25, 25, 25, 25, 215, 215, 215, 215],
    [30, 30, 30, 30, 210, 210, 210, 210],
    [35, 35, 35, 35, 205, 205, 205, 205],
    [40, 40, 40, 40, 200, 200, 200, 200],
    [45, 45, 45, 45, 195, 195, 195, 195],
    [50, 50, 50, 50, 190, 190, 190, 190],
    [55, 55, 55, 55, 185, 185, 185, 185],
];

function normalize(input: unknown): { image: number[][]; window: number; k: number; R: number } {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.image) ? task.image : [];
    const rows: number[][] = [];
    for (const entry of raw) {
        if (!Array.isArray(entry)) continue;
        rows.push(
            entry
                .slice(0, 12)
                .map((value) => Math.max(0, Math.min(255, Math.round(Number(value) || 0)))),
        );
        if (rows.length >= 12) break;
    }
    const cols = Math.max(0, ...rows.map((row) => row.length));
    const image =
        rows.length > 0 && cols > 0
            ? rows.map((row) => Array.from({ length: cols }, (_, col) => row[col] ?? 0))
            : DEFAULT_IMAGE.map((row) => [...row]);
    const windowSize = Number.isFinite(task.window) ? Math.trunc(Number(task.window)) : 3;
    const window = Math.max(3, Math.min(15, windowSize % 2 === 0 ? windowSize + 1 : windowSize));
    const k = Number.isFinite(task.k) ? Math.max(0, Math.min(1, Number(task.k))) : 0.2;
    const R = Number.isFinite(task.R) ? Math.max(1, Math.min(255, Number(task.R))) : 128;
    return { image, window, k, R };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { image, window: windowSize, k, R } = normalize(input);
    const rows = image.length;
    const cols = image[0]!.length;
    const half = Math.floor(windowSize / 2);
    const thresholds: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(0),
    );
    const binary: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

    let activeRow = -1;
    let activeCol = -1;
    let classified = 0;
    let foreground = 0;
    let windows: Array<[number, number]> = [];
    let mean = 0;
    let deviation = 0;
    let threshold = 0;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const done = row * cols + col < classified;
                const inWindow = windows.some(([r, c]) => r === row && c === col);
                let state: EntityState = "idle";
                if (row === activeRow && col === activeCol) state = "comparing";
                else if (inWindow) state = "highlight";
                else if (done) state = binary[row]![col] === 1 ? "sorted" : "visited";
                entities.push({
                    id: `px-${row}-${col}`,
                    type: "cell",
                    label: done ? String(binary[row]![col]) : String(image[row]![col]),
                    value: done ? binary[row]![col]! : image[row]![col]!,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        intensity: image[row]![col]!,
                        threshold: Number((thresholds[row]![col] ?? 0).toFixed(6)),
                        binary: binary[row]![col]!,
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                window: windowSize,
                k,
                R,
                activeRow,
                activeCol,
                mean: Number(mean.toFixed(6)),
                std: Number(deviation.toFixed(6)),
                threshold: Number(threshold.toFixed(6)),
                windowSize: windows.length,
                thresholds: thresholds.map((row) => row.map((value) => Number(value.toFixed(6)))),
                binary: binary.map((row) => [...row]),
                foreground,
                ...extra,
            },
        };
    };

    yield snap(
        `Read a ${rows} by ${cols} image; window ${windowSize}, k ${k}, dynamic range ${R}.`,
        0,
    );

    for (let row = 0; row < rows; row += 1) {
        yield snap(`Process row ${row}.`, 1);
        for (let col = 0; col < cols; col += 1) {
            activeRow = row;
            activeCol = col;
            windows = [];
            for (let dr = -half; dr <= half; dr += 1) {
                for (let dc = -half; dc <= half; dc += 1) {
                    windows.push([
                        Math.max(0, Math.min(rows - 1, row + dr)),
                        Math.max(0, Math.min(cols - 1, col + dc)),
                    ]);
                }
            }
            yield snap(
                `Pixel (${row}, ${col}): collect the ${windows.length} window samples, clamped at the border.`,
                2,
            );

            let sum = 0;
            let sumSquares = 0;
            for (const [r, c] of windows) {
                const value = image[r]![c]!;
                sum += value;
                sumSquares += value * value;
            }
            const count = windows.length;
            mean = sum / count;
            deviation = Math.sqrt(Math.max(0, sumSquares / count - mean * mean));
            yield snap(
                `Mean ${mean.toFixed(3)} and standard deviation ${deviation.toFixed(3)} over ${count} samples.`,
                3,
            );

            threshold = mean * (1 + k * (deviation / R - 1));
            thresholds[row]![col] = threshold;
            yield snap(
                `T = ${mean.toFixed(3)} (1 + ${k} (${deviation.toFixed(3)} / ${R} - 1)) = ${threshold.toFixed(3)}.`,
                4,
            );

            const decision = image[row]![col]! > threshold ? 1 : 0;
            binary[row]![col] = decision;
            classified = row * cols + col + 1;
            if (decision === 1) foreground += 1;
            yield snap(
                `Intensity ${image[row]![col]} ${decision === 1 ? "exceeds" : "does not exceed"} ${threshold.toFixed(3)} → ${decision === 1 ? "foreground" : "background"}.`,
                4,
                { pixel: [row, col], decision },
            );
        }
    }

    activeRow = -1;
    activeCol = -1;
    windows = [];
    yield snap(`Record the binary image: ${foreground} foreground pixel(s) of ${rows * cols}.`, 5, {
        foreground,
    });
    yield snap("Done: every pixel has a threshold from its local mean and deviation.", 6);
}

const module: AlgorithmModule = {
    id: "sauvola-thresholding",
    name: "Sauvola Adaptive Thresholding",
    category: "computer-vision",
    complexity: { time: "O(W · H · w^2)", space: "O(W · H)" },
    defaultInput: { image: DEFAULT_IMAGE, window: 3, k: 0.2, R: 128 },
    visualType: "grid",
    run,
    pseudocode: [
        "input: grayscale image I, window size w, sensitivity k, dynamic range R",
        "for every pixel (r, c)",
        "collect the window of I centered at (r, c), clamped to the image",
        "mean <- window average; std <- window standard deviation",
        "T <- mean (1 + k (std / R - 1)); mark (r, c) as foreground if I[r, c] > T, else background",
        "record the binary image",
        "done: report the threshold map and the foreground count",
    ],
    education: {
        intuition:
            "A photocopied page is bright in the middle and dark at the edges, so one global cutoff cannot separate ink from paper everywhere. Sauvola's rule asks each pixel's neighborhood what 'paper' looks like there: the local mean is the local background level, and the local deviation says how much contrast the neighborhood has. Where contrast is high the threshold climbs toward the mean so the darker side of an edge survives; where the neighborhood is flat the threshold drops so plain paper stays white.",
        invariants: [
            "Each threshold lies between mean (1 - k) and mean when the deviation is between 0 and R.",
            "A pixel is foreground exactly when its intensity exceeds its own threshold.",
            "The window is clamped, so border pixels use fewer distinct samples but the same number of samples.",
            "A uniform image with k > 0 becomes entirely foreground, and with k = 0 entirely background.",
        ],
        correctness:
            "The decision rule is applied per pixel with that pixel's own threshold, so the binary image is exactly the predicate I > T evaluated pointwise; nothing about the order of processing affects the result. The window statistics are the sample mean and standard deviation of the clamped neighborhood, computed in one pass with the sum and sum of squares, where the variance is max(0, E[x^2] - E[x]^2) to guard against rounding. The test recomputes every window statistic with a straightforward double loop and compares the whole threshold and binary maps.",
        complexityRationale:
            "Each of the W H pixels gathers a w by w window, so the time is proportional to W H w^2; using an integral image would reduce it to O(W H) but adds a preprocessing step. The threshold and binary maps hold one value per pixel, and each frame copies them, so the space is O(W H).",
        uses: [
            "Binarizing scanned documents with uneven illumination",
            "Segmentation of microscopy images",
            "Preprocessing for optical character recognition",
            "Detecting defects against a textured background",
        ],
        references: [
            "J. Sauvola and M. Pietikainen, Adaptive document image binarization, Pattern Recognition, 2000",
            "R. C. Gonzalez and R. E. Woods, Digital Image Processing, thresholding chapter",
            "P. D. Thouin, Efficient thresholding for document images, 2007",
        ],
        workedExample:
            "For a 3 by 3 window around a pixel with mean 100 and standard deviation 40, R = 128 and k = 0.2 give T = 100 (1 + 0.2 (40/128 - 1)) = 100 (1 - 0.1375) = 86.25. An intensity of 90 is foreground, while 80 is background. In a flat window with deviation 0 the threshold is 80, so even a mid-gray 100 becomes foreground, which is the known behavior on empty regions.",
    },
};

export default module;
