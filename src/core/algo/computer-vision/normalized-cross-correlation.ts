/**
 * normalized-cross-correlation.ts – Normalized Cross-Correlation Template Match
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Template matching slides a small template T over an image I and scores every
 * placement. Raw differences are fooled by brightness changes, so the score is
 * normalized by the local energy:
 *
 *   NCC = Σ (I - μI)(T - μT) / sqrt( Σ (I - μI)² · Σ (T - μT)² )
 *
 * μI and μT are the means of the window and the template. NCC lies in [-1, 1]:
 * 1 is a perfect match, 0 is no linear relation, -1 is an inverted match. When
 * either patch is constant the denominator is zero and the score is defined as
 * 0. The best placement is the argmax.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H · w · h) for a w×h template
 *   Space: O(W · H) for the score map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The window under test is PINK (highlight).
 *   - Its top-left pixel is YELLOW (comparing).
 *   - The best placement so far is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - NCC is invariant to affine changes of brightness and contrast.
 *   - The score is bounded by ±1 by the Cauchy-Schwarz inequality.
 *   - A constant template scores 0 everywhere.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [0, 1, 2, 1, 0, 1],
    [1, 4, 5, 4, 1, 2],
    [2, 5, 9, 5, 2, 1],
    [1, 4, 5, 4, 1, 0],
    [0, 1, 2, 1, 0, 1],
    [1, 2, 1, 0, 1, 2],
];

const DEFAULT_TEMPLATE: Image = [
    [4, 5, 4],
    [5, 9, 5],
    [4, 5, 4],
];

/**
 * Build the grid cells for one frame.
 *
 * @param image The source image.
 * @param states `row,col` → state overrides.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(image: Image, states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < image.length; row += 1) {
        const imageRow = image[row];
        if (!imageRow) {
            continue;
        }
        for (let col = 0; col < imageRow.length; col += 1) {
            const intensity = imageRow[col] ?? 0;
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
 * The normalized cross-correlation generator.
 *
 * @param input `{ image, template }` – grayscale image and template.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Image; template?: Image } | null) ?? {};
    const rawImage = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, rawImage[0]?.length ?? 1);
    const image: Image = rawImage.map((row) =>
        Array.from({ length: cols }, (_, col) => Number(row?.[col] ?? 0)),
    );
    const rawTemplate =
        Array.isArray(task.template) && task.template.length > 0 ? task.template : DEFAULT_TEMPLATE;
    const templateCols = Math.max(1, rawTemplate[0]?.length ?? 1);
    const template: Image = rawTemplate.map((row) =>
        Array.from({ length: templateCols }, (_, col) => Number(row?.[col] ?? 0)),
    );
    const rows = image.length;
    const templateRows = template.length;
    const maxRow = Math.max(-1, rows - templateRows);
    const maxCol = Math.max(-1, cols - templateCols);

    const templateValues = template.flat();
    const templateMean =
        templateValues.reduce((sum, value) => sum + value, 0) / Math.max(1, templateValues.length);
    const templateEnergy = templateValues.reduce(
        (sum, value) => sum + (value - templateMean) ** 2,
        0,
    );

    let bestScore = -2;
    let bestRow = 0;
    let bestCol = 0;

    let step = 0;
    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(image, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows,
            cols,
            templateRows,
            templateCols,
            template: template.map((row) => row.join(",")).join(";"),
            bestScore,
            bestRow,
            bestCol,
            ...extra,
        },
    });

    yield emit(0, `Slide a ${templateCols}×${templateRows} template over a ${cols}×${rows} image.`);

    for (let r = 0; r <= maxRow; r += 1) {
        for (let c = 0; c <= maxCol; c += 1) {
            const windowStates = new Map<string, EntityState>([[`${r},${c}`, "comparing"]]);
            let windowSum = 0;
            for (let dr = 0; dr < templateRows; dr += 1) {
                for (let dc = 0; dc < templateCols; dc += 1) {
                    windowSum += image[r + dr]?.[c + dc] ?? 0;
                    windowStates.set(`${r + dr},${c + dc}`, "highlight");
                }
            }
            windowStates.set(`${r},${c}`, "comparing");

            yield emit(1, `Test placement (${r}, ${c}).`, windowStates, { row: r, col: c });

            const windowMean = windowSum / Math.max(1, templateRows * templateCols);
            yield emit(
                2,
                `Window mean μI = ${windowMean.toFixed(3)}, template mean μT = ${templateMean.toFixed(3)}.`,
                windowStates,
                { row: r, col: c, windowMean, templateMean },
            );

            let numerator = 0;
            let windowEnergy = 0;
            for (let dr = 0; dr < templateRows; dr += 1) {
                for (let dc = 0; dc < templateCols; dc += 1) {
                    const windowValue = (image[r + dr]?.[c + dc] ?? 0) - windowMean;
                    const templateValue = (template[dr]?.[dc] ?? 0) - templateMean;
                    numerator += windowValue * templateValue;
                    windowEnergy += windowValue * windowValue;
                }
            }
            yield emit(
                3,
                `Numerator Σ (I - μI)(T - μT) = ${numerator.toFixed(3)}.`,
                windowStates,
                { row: r, col: c, numerator },
            );

            const denominator = Math.sqrt(Math.max(0, windowEnergy) * Math.max(0, templateEnergy));
            yield emit(
                4,
                `Denominator = sqrt(${windowEnergy.toFixed(3)} · ${templateEnergy.toFixed(3)}) = ${denominator.toFixed(3)}.`,
                windowStates,
                { row: r, col: c, denominator },
            );

            const score = denominator > 0 ? numerator / denominator : 0;
            yield emit(5, `NCC(${r}, ${c}) = ${score.toFixed(4)}.`, windowStates, {
                row: r,
                col: c,
                score,
            });

            if (score > bestScore) {
                bestScore = score;
                bestRow = r;
                bestCol = c;
                yield emit(
                    6,
                    `New best score ${bestScore.toFixed(4)} at (${bestRow}, ${bestCol}).`,
                    windowStates,
                    { row: r, col: c, score, best: true },
                );
            }
        }
    }

    const bestStates = new Map<string, EntityState>();
    for (let dr = 0; dr < templateRows; dr += 1) {
        for (let dc = 0; dc < templateCols; dc += 1) {
            bestStates.set(`${bestRow + dr},${bestCol + dc}`, "sorted");
        }
    }
    yield emit(
        7,
        `Done: best match at (${bestRow}, ${bestCol}) with NCC = ${bestScore.toFixed(4)}.`,
        bestStates,
        { score: bestScore, best: true },
    );
}

/** The normalized cross-correlation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Compare the template with a window after removing each one's average brightness. What remains is shape, not level. Dividing the product sum by the two patches' energies turns that into a number between -1 and 1 that does not care about contrast either, so a dim copy of the template still scores near 1.",
        invariants: [
            "Every placement uses the same template mean and energy.",
            "The score is bounded by ±1 by the Cauchy-Schwarz inequality.",
            "A placement with a constant window or a constant template scores 0.",
        ],
        correctness:
            "For each placement, the centered window vector u and the centered template vector v have NCC = u·v / (‖u‖‖v‖), which is the cosine of the angle between them. The cosine is 1 exactly when u is a positive multiple of v, 0 when they are orthogonal, and -1 when u is a negative multiple. Maximizing it therefore picks the placement whose shape best matches the template, independent of scale or offset. When either vector is zero the angle is undefined, and defining the score as 0 is the standard neutral choice.",
        complexityRationale:
            "There are (W-w+1)(H-h+1) placements and each touches w·h pixels twice, so time is O(W·H·w·h). The score map and the image each use one number per pixel.",
        uses: [
            "Object localization in industrial inspection",
            "Stereo correspondence and motion estimation",
            "Image registration and change detection",
        ],
        references: [
            "Lewis, J., 'Fast normalized cross-correlation', Vision Interface 1995",
            "Brunelli, R., Template Matching Techniques in Computer Vision, Wiley",
            "Szeliski, R., Computer Vision: Algorithms and Applications, Springer",
        ],
        workedExample:
            "For the template [[1,2],[3,4]] centered to [[-2,-1],[1,2]] and a window [[2,4],[6,8]] centered to [[-4,-2],[2,4]], the numerator is 8 + 2 + 2 + 8 = 20 and the energies are 40 and 10, so NCC = 20 / sqrt(400) = 1. The window is exactly twice the template, which normalization recognizes as a perfect shape match.",
    },

    id: "normalized-cross-correlation",
    name: "Normalized Cross-Correlation",
    category: "computer-vision",
    complexity: { time: "O(W·H·w·h)", space: "O(W·H)" },
    defaultInput: { image: DEFAULT_IMAGE, template: DEFAULT_TEMPLATE },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the score map S <- 0",
        "for each placement (r, c)",
        "μI <- mean of the window, μT <- mean of the template",
        "num <- Σ (I - μI)(T - μT)",
        "den <- sqrt(Σ (I - μI)² · Σ (T - μT)²)",
        "S[r,c] <- num / den, or 0 when den = 0",
        "if S[r,c] > best then best <- S[r,c], bestPos <- (r, c)",
        "done: the best placement is the match",
    ],
};

export default module;
