/**
 * otsu-threshold.ts – Otsu's automatic threshold
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Otsu's method chooses the intensity threshold that best separates an image
 * into two classes. For every candidate threshold t it treats the pixels
 * with intensity at most t as background and the rest as foreground, then
 * measures the between-class variance
 *
 *   σ²_b(t) = w0(t) · w1(t) · (μ0(t) − μ1(t))²
 *
 * where w0, w1 are the class probabilities and μ0, μ1 their means. The
 * threshold with the largest σ²_b is returned. It is the same as minimizing
 * the weighted within-class variance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H + L) for a W×H image with L intensity levels
 *   Space: O(L) for the histogram
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Pixels at or below the candidate threshold are BLUE (visited).
 *   - Pixels above it stay GRAY (unvisited).
 *   - The winning threshold paints the two classes GREEN and CYAN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The threshold only depends on the histogram, not on pixel positions.
 *   - Ties resolve to the smallest threshold.
 *   - Otsu is invariant to a monotone remapping of intensities.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [0, 0, 1, 1, 2],
    [0, 0, 1, 2, 2],
    [3, 3, 4, 4, 4],
    [3, 4, 4, 5, 5],
    [4, 5, 5, 5, 5],
];

/**
 * Build the grid cells for one frame.
 *
 * @param image The grayscale image.
 * @param threshold Candidate threshold, or null before the sweep.
 * @param final Whether the winning threshold has been chosen.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(image: Image, threshold: number | null, final: boolean): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < image.length; row += 1) {
        const imageRow = image[row];
        if (!imageRow) {
            continue;
        }
        for (let col = 0; col < imageRow.length; col += 1) {
            const intensity = imageRow[col] ?? 0;
            let state: EntityState = "unvisited";
            if (threshold !== null) {
                const background = intensity <= threshold;
                if (final) {
                    state = background ? "sorted" : "path";
                } else {
                    state = background ? "visited" : "unvisited";
                }
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(intensity),
                value: intensity,
                state,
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
 * The Otsu threshold generator.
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

    const values = image.flat();
    const total = Math.max(1, values.length);
    const maxVal = values.reduce((high, value) => Math.max(high, value), 0);

    const histogram = new Array<number>(maxVal + 1).fill(0);
    for (const value of values) {
        histogram[value] = (histogram[value] ?? 0) + 1;
    }

    let step = 0;
    const frame = (
        line: number,
        description: string,
        threshold: number | null,
        final: boolean,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(image, threshold, final),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, `Histogram built over intensities 0 to ${maxVal}.`, null, false, {
        levels: maxVal + 1,
        pixels: total,
    });
    step += 1;

    const sumAll = values.reduce((sum, value) => sum + value, 0);
    let weightBackground = 0;
    let sumBackground = 0;
    let bestThreshold = 0;
    let bestVariance = -1;

    for (let t = 0; t <= maxVal; t += 1) {
        yield frame(1, `Try threshold t = ${t}.`, t, false, { threshold: t });
        step += 1;

        weightBackground += histogram[t] ?? 0;
        const weightForeground = total - weightBackground;

        yield frame(
            2,
            `Classes: background weight ${weightBackground}, foreground weight ${weightForeground}.`,
            t,
            false,
            { threshold: t, background: weightBackground, foreground: weightForeground },
        );
        step += 1;

        sumBackground += t * (histogram[t] ?? 0);
        const meanBackground = weightBackground > 0 ? sumBackground / weightBackground : 0;
        const meanForeground =
            weightForeground > 0 ? (sumAll - sumBackground) / weightForeground : 0;

        yield frame(
            3,
            `Class means: background ${meanBackground.toFixed(3)}, foreground ${meanForeground.toFixed(3)}.`,
            t,
            false,
            { threshold: t, meanBackground, meanForeground },
        );
        step += 1;

        const variance =
            weightBackground * weightForeground * (meanBackground - meanForeground) ** 2;
        yield frame(
            4,
            `Between-class variance at t = ${t} is ${variance.toFixed(3)}.`,
            t,
            false,
            { threshold: t, variance },
        );
        step += 1;

        if (variance > bestVariance) {
            bestVariance = variance;
            bestThreshold = t;
            yield frame(
                5,
                `New best threshold ${bestThreshold} with variance ${bestVariance.toFixed(3)}.`,
                bestThreshold,
                false,
                { threshold: bestThreshold, variance: bestVariance },
            );
            step += 1;
        }
    }

    yield frame(
        6,
        `Done: threshold ${bestThreshold} splits the image into two classes.`,
        bestThreshold,
        true,
        { threshold: bestThreshold, variance: Math.max(0, bestVariance) },
    );
}

/** The Otsu threshold module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Otsu's method asks which threshold makes the two resulting groups as different as possible. It scores each candidate by the between-class variance, a weighted squared gap between the group means, and keeps the best score.",
        invariants: [
            "Every candidate threshold partitions all pixels into exactly two classes.",
            "The class weights sum to the total pixel count.",
            "With integer tie-breaking, the chosen threshold is the smallest one attaining the maximum score.",
        ],
        correctness:
            "Maximizing between-class variance is algebraically the same as minimizing the within-class variance, because the total variance is fixed and splits into the between and within parts. The threshold that minimizes the within-class spread therefore maximizes the between-class term, which is exactly what the sweep selects.",
        complexityRationale:
            "The histogram is built in one pass over the pixels, and each of the L intensity levels is examined once with O(1) running sums. Only the histogram and a few scalars are stored, so space is O(L).",
        uses: [
            "Binarizing scanned documents before OCR",
            "Segmenting foreground from background in microscopy",
            "Choosing a cut point for a 1D feature histogram",
        ],
        references: [
            "Otsu, A Threshold Selection Method from Gray-Level Histograms, IEEE Transactions on Systems, Man, and Cybernetics 9 (1979)",
            "Gonzalez and Woods, Digital Image Processing, Chapter 10",
        ],
        workedExample:
            "For the intensities 0, 0, 1, 1, 2, 2, 3, 3 the sweep evaluates t = 0, 1, 2, 3. At t = 1 the classes are {0,0,1,1} and {2,2,3,3} with equal weights 4/8 and means 0.5 and 2.5, so the between-class variance is 0.5 · 0.5 · (0.5 − 2.5)² = 1.0. No other cut reaches that value, so 1 is returned.",
    },

    id: "otsu-threshold",
    name: "Otsu Threshold",
    category: "geometry",
    complexity: { time: "O(W·H + L)", space: "O(L)" },
    defaultInput: { image: DEFAULT_IMAGE },
    visualType: "grid",
    run,
    pseudocode: [
        "build the intensity histogram",
        "for each candidate threshold t",
        "split pixels into background (≤ t) and foreground (> t)",
        "compute class weights and means",
        "between-class variance = w0 · w1 · (m0 − m1)²",
        "keep t with the largest variance",
        "done: the best t separates the image",
    ],
};

export default module;
