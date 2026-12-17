/**
 * ssim.ts - Structural Similarity Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SSIM compares two images through the statistics of a sliding window instead
 * of raw pixel differences. With local means muX, muY, variances sX², sY²,
 * covariance sXY, and the stabilizing constants C1, C2:
 *
 *   luminance = (2 muX muY + C1) / (muX² + muY² + C1)
 *   contrast-structure = (2 sXY + C2) / (sX² + sY² + C2)
 *   SSIM = luminance · contrast-structure
 *
 * The luminance term catches brightness shifts, the contrast-structure term
 * catches loss of texture and edges, and averaging over windows gives one
 * perceptual quality number in which 1 means identical.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W·H·w²) for a w by w window over a W by H image
 *   Space: O(W·H) for the local score map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per window position; its label is the local SSIM.
 *   - The window being evaluated is YELLOW (comparing).
 *   - Finished windows are GREEN (sorted); low scores turn RED (error).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DYNAMIC_RANGE = 255;

const DEFAULT_A: Image = [
    [52, 55, 61, 59, 79],
    [75, 71, 72, 80, 82],
    [95, 93, 83, 90, 96],
    [108, 107, 105, 110, 112],
    [120, 118, 117, 119, 125],
];

const DEFAULT_B: Image = [
    [50, 54, 60, 62, 78],
    [76, 70, 74, 79, 84],
    [94, 95, 82, 91, 95],
    [110, 106, 104, 112, 111],
    [121, 117, 119, 118, 126],
];

interface Setup {
    a: Image;
    b: Image;
    window: number;
}

function normalize(input: unknown): Setup {
    const task = (input as { a?: unknown; b?: unknown; window?: unknown } | null) ?? {};
    const toImage = (value: unknown, fallback: Image): Image =>
        Array.isArray(value) && value.length > 0 && value.every((row) => Array.isArray(row))
            ? (value as unknown[][]).map((row) => row.map((cell) => Number(cell) || 0))
            : fallback.map((row) => [...row]);
    const rawA = toImage(task.a, DEFAULT_A);
    const rawB = toImage(task.b, DEFAULT_B);
    const rows = Math.min(rawA.length, rawB.length);
    const cols = Math.min(
        Math.max(...rawA.map((row) => row.length)),
        Math.max(...rawB.map((row) => row.length)),
    );
    if (rows < 2 || cols < 2) {
        return {
            a: DEFAULT_A.map((row) => [...row]),
            b: DEFAULT_B.map((row) => [...row]),
            window: 3,
        };
    }
    const clamp = (value: number): number => Math.max(0, Math.min(DYNAMIC_RANGE, value));
    const a = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => clamp(Math.round(rawA[r]?.[c] ?? 0))),
    );
    const b = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => clamp(Math.round(rawB[r]?.[c] ?? 0))),
    );
    const window = Number.isFinite(task.window)
        ? Math.max(2, Math.min(Math.min(rows, cols), Math.floor(Number(task.window))))
        : Math.min(3, Math.min(rows, cols));
    return { a, b, window };
}

interface WindowStats {
    meanX: number;
    meanY: number;
    varX: number;
    varY: number;
    covariance: number;
    luminance: number;
    contrastStructure: number;
    ssim: number;
}

function windowStats(
    a: Image,
    b: Image,
    row: number,
    col: number,
    size: number,
    c1: number,
    c2: number,
): WindowStats {
    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumYY = 0;
    let sumXY = 0;
    for (let dr = 0; dr < size; dr += 1) {
        for (let dc = 0; dc < size; dc += 1) {
            const x = a[row + dr]?.[col + dc] ?? 0;
            const y = b[row + dr]?.[col + dc] ?? 0;
            sumX += x;
            sumY += y;
            sumXX += x * x;
            sumYY += y * y;
            sumXY += x * y;
        }
    }
    const n = size * size;
    const meanX = sumX / n;
    const meanY = sumY / n;
    const varX = Math.max(0, sumXX / n - meanX * meanX);
    const varY = Math.max(0, sumYY / n - meanY * meanY);
    const covariance = sumXY / n - meanX * meanY;
    const luminance = (2 * meanX * meanY + c1) / (meanX * meanX + meanY * meanY + c1);
    const contrastStructure = (2 * covariance + c2) / (varX + varY + c2);
    return {
        meanX,
        meanY,
        varX,
        varY,
        covariance,
        luminance,
        contrastStructure,
        ssim: luminance * contrastStructure,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { a, b, window } = normalize(input);
    const rows = Math.max(1, a.length - window + 1);
    const cols = Math.max(1, (a[0]?.length ?? 1) - window + 1);
    const c1 = (0.01 * DYNAMIC_RANGE) ** 2;
    const c2 = (0.03 * DYNAMIC_RANGE) ** 2;
    const scores: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    let total = 0;
    let computed = 0;
    let current = -1;
    let stats: WindowStats | null = null;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const index = r * cols + c;
                const value = scores[r]?.[c] ?? 0;
                let state: EntityState = "idle";
                if (index === current) state = "comparing";
                else if (index < computed) state = value < 0.5 ? "error" : "sorted";
                entities.push({
                    id: `win-${r}-${c}`,
                    type: "cell" as const,
                    label: index < computed ? value.toFixed(3) : ".",
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, index },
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
                window,
                c1,
                c2,
                ssimMap: scores.map((line2) => line2.map((value) => Number(value.toFixed(9)))),
                total: Number(total.toFixed(9)),
                mean: computed > 0 ? Number((total / computed).toFixed(9)) : 0,
                ...extra,
            },
        };
    };

    yield snap(
        `Compare a ${a.length}×${a[0]?.length ?? 0} window grid of size ${window}; L = ${DYNAMIC_RANGE}.`,
        0,
        {
            imageA: a.flat(),
            imageB: b.flat(),
        },
    );
    yield snap(`Constants C1 = ${c1.toFixed(4)} and C2 = ${c2.toFixed(4)}.`, 1);

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            current = r * cols + c;
            yield snap(`Window at row ${r}, column ${c}.`, 2);
            stats = windowStats(a, b, r, c, window, c1, c2);
            yield snap(
                `Local means: muX = ${stats.meanX.toFixed(3)}, muY = ${stats.meanY.toFixed(3)}.`,
                3,
                { meanX: stats.meanX, meanY: stats.meanY },
            );
            yield snap(
                `Local variances and covariance: sX² = ${stats.varX.toFixed(3)}, sY² = ${stats.varY.toFixed(3)}, sXY = ${stats.covariance.toFixed(3)}.`,
                4,
                { varX: stats.varX, varY: stats.varY, covariance: stats.covariance },
            );
            yield snap(`Luminance term = ${stats.luminance.toFixed(6)}.`, 5, {
                luminance: stats.luminance,
            });
            yield snap(`Contrast-structure term = ${stats.contrastStructure.toFixed(6)}.`, 5, {
                contrastStructure: stats.contrastStructure,
            });
            total += stats.ssim;
            computed += 1;
            scores[r]![c] = stats.ssim;
            yield snap(
                `Local SSIM = ${stats.ssim.toFixed(6)}; running mean = ${(total / computed).toFixed(6)}.`,
                5,
                {
                    localSsim: stats.ssim,
                },
            );
        }
    }

    current = rows * cols;
    yield snap(
        `Done: mean SSIM = ${(total / Math.max(1, computed)).toFixed(6)} over ${computed} window(s).`,
        6,
        {
            meanSsim: Number((total / Math.max(1, computed)).toFixed(9)),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Pixels differ for many uninteresting reasons: a small brightness shift moves every value but leaves the picture looking the same. SSIM instead compares what the eye uses: the average brightness, the spread of intensities, and whether the two images rise and fall together. Those three statistics are combined per window, so a blurred edge loses structure while a uniform brightening only moves luminance.",
        invariants: [
            "Every local score lies between -1 and 1, and equals 1 exactly when the two windows are identical.",
            "The metric is symmetric: SSIM(X, Y) = SSIM(Y, X).",
            "The luminance and contrast-structure terms are both bounded by 1 in magnitude.",
        ],
        correctness:
            "For a window, luminance is the normalized comparison of the two means and contrast-structure is the normalized comparison of the centered second moments, each written with a constant that keeps the ratio finite when a moment is zero. By the Cauchy-Schwarz inequality the covariance never exceeds the product of the standard deviations, so each term is at most one and reaches it exactly when the windows are equal. Their product is therefore a bounded similarity that is one only for identical windows, and the mean over windows preserves that range.",
        complexityRationale:
            "Each window touches w² pixels, and there are (W - w + 1)(H - w + 1) of them, so the total work is O(W·H·w²); the accumulation and the score map are O(W·H).",
        uses: [
            "Image and video compression quality assessment",
            "Benchmarking denoising, super-resolution, and generative models",
            "Perceptual loss terms in training objectives",
            "Monitoring display and codec pipelines",
        ],
        references: [
            "Z. Wang, A. C. Bovik, H. R. Sheikh, and E. P. Simoncelli, 'Image Quality Assessment: From Error Visibility to Structural Similarity', IEEE Transactions on Image Processing 13(4), 2004",
            "Gonzalez and Woods, Digital Image Processing, Chapter on image quality",
        ],
        workedExample:
            "Two windows that differ only by adding ten to every pixel share their variances and covariance but have means ten apart. The structure term stays near one while the luminance term drops below one, so the product reports a mild penalty. If the second window instead loses its texture, the variance mismatch drives the structure term down and the score falls sharply.",
    },
    id: "ssim",
    name: "Structural Similarity Index",
    category: "computer-vision",
    complexity: { time: "O(W·H·w²)", space: "O(W·H)" },
    defaultInput: { a: DEFAULT_A, b: DEFAULT_B, window: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "read images X and Y, the window size, and the dynamic range L",
        "set the constants C1 <- (0.01 L)² and C2 <- (0.03 L)²",
        "for each window position",
        "  compute the local means muX and muY",
        "  compute the local variances and the covariance",
        "  luminance <- (2 muX muY + C1) / (muX² + muY² + C1);   contrast-structure <- (2 cov + C2) / (varX + varY + C2);   local SSIM <- luminance · contrast-structure; add it to the total",
        "done: report the mean SSIM over all windows",
    ],
};

export default module;
