/**
 * difference-of-gaussians.ts – Difference of Gaussians (DoG) Blob Detector
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Blurring an image with two Gaussians of different width produces a band-pass
 * filter when the results are subtracted:
 *
 *   D = G(σ1) * I − G(σ2) * I,   σ1 < σ2
 *
 * D is positive inside bright blobs smaller than σ2 and negative in the dark
 * ring around them, so local maxima of D mark blob centers. Because the DoG
 * approximates the Laplacian of Gaussian scaled by (σ2² − σ1²) / 2, it responds
 * to intensity changes at one scale and ignores both flat regions and very
 * fine noise.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H · k²) for a k×k Gaussian support
 *   Space: O(W · H) for the two blurred images and the difference
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pixel being processed is YELLOW (comparing).
 *   - Blob centers are GREEN (sorted).
 *   - Rejected pixels stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - D is unchanged by adding a constant to the image, since both blurs are
 *     normalized averages.
 *   - Swapping σ1 and σ2 flips the sign of D.
 *   - A blob is accepted only when it is a strict local maximum above the
 *     threshold.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 3, 3, 3, 0, 0],
    [0, 3, 9, 9, 9, 3, 0],
    [0, 3, 9, 9, 9, 3, 0],
    [0, 3, 9, 9, 9, 3, 0],
    [0, 0, 3, 3, 3, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
];

/** Normalized 1D Gaussian weights for the given standard deviation. */
function gaussianKernel(sigma: number): number[] {
    const radius = Math.max(1, Math.ceil(2 * sigma));
    const kernel: number[] = [];
    let sum = 0;
    for (let d = -radius; d <= radius; d += 1) {
        const weight = Math.exp(-(d * d) / (2 * sigma * sigma));
        kernel.push(weight);
        sum += weight;
    }
    return kernel.map((weight) => weight / sum);
}

/** Full 2D Gaussian blur with clamped borders. */
function blur(image: Image, sigma: number, rows: number, cols: number): number[][] {
    const kernel = gaussianKernel(sigma);
    const radius = (kernel.length - 1) / 2;
    const at = (r: number, c: number): number =>
        image[Math.max(0, Math.min(rows - 1, r))]?.[Math.max(0, Math.min(cols - 1, c))] ?? 0;
    const out: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            let acc = 0;
            for (let dr = -radius; dr <= radius; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    acc +=
                        (kernel[dr + radius] ?? 0) *
                        (kernel[dc + radius] ?? 0) *
                        at(r + dr, c + dc);
                }
            }
            out[r]![c] = acc;
        }
    }
    return out;
}

/**
 * Build the grid cells for one frame.
 *
 * @param values The map displayed in this frame.
 * @param states `row,col` → state overrides.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(values: number[][], states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < values.length; row += 1) {
        const valueRow = values[row];
        if (!valueRow) {
            continue;
        }
        for (let col = 0; col < valueRow.length; col += 1) {
            const value = valueRow[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value.toFixed(2),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, value },
            });
        }
    }
    return cells;
}

/**
 * The difference-of-Gaussians generator.
 *
 * @param input `{ image, sigma1, sigma2, threshold }` – grayscale image and
 *              scale settings.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { image?: Image; sigma1?: number; sigma2?: number; threshold?: number } | null) ??
        {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image: Image = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => Number(row?.[col] ?? 0)),
    );
    const rows = image.length;
    const sigma1 = Number.isFinite(task.sigma1) && Number(task.sigma1) > 0 ? Number(task.sigma1) : 1;
    const sigma2 = Number.isFinite(task.sigma2) && Number(task.sigma2) > sigma1 ? Number(task.sigma2) : 2;
    const threshold = Number.isFinite(task.threshold) ? Number(task.threshold) : 0.5;

    const fine = blur(image, sigma1, rows, cols);
    const coarse = blur(image, sigma2, rows, cols);
    const dog: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

    let step = 0;
    const emit = (
        line: number,
        description: string,
        display: number[][],
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, sigma1, sigma2, threshold, ...extra },
    });

    yield emit(0, `Blur the image with σ1 = ${sigma1}; this keeps fine detail.`, fine);
    yield emit(1, `Blur the image with σ2 = ${sigma2}; this keeps coarse structure.`, coarse);

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const key = `${r},${c}`;
            yield emit(2, `Process pixel (${r}, ${c}).`, dog, new Map([[key, "comparing"]]), {
                row: r,
                col: c,
            });
            const value = (fine[r]?.[c] ?? 0) - (coarse[r]?.[c] ?? 0);
            dog[r]![c] = value;
            yield emit(
                3,
                `D = A - B = ${(fine[r]?.[c] ?? 0).toFixed(3)} - ${(coarse[r]?.[c] ?? 0).toFixed(3)} = ${value.toFixed(3)}.`,
                dog,
                new Map([[key, "comparing"]]),
                { row: r, col: c, value },
            );
        }
    }

    const blobs: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const value = dog[r]?.[c] ?? 0;
            yield emit(4, `Check (${r}, ${c}): D = ${value.toFixed(3)} against threshold ${threshold}.`, dog, new Map([[`${r},${c}`, "comparing"]]), {
                row: r,
                col: c,
                value,
            });
            if (value <= threshold) {
                continue;
            }
            let isMaximum = true;
            for (let dr = -1; dr <= 1 && isMaximum; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    if (dr === 0 && dc === 0) {
                        continue;
                    }
                    if ((dog[r + dr]?.[c + dc] ?? 0) >= value) {
                        isMaximum = false;
                        break;
                    }
                }
            }
            if (isMaximum) {
                blobs.push([r, c]);
                yield emit(
                    5,
                    `(${r}, ${c}) is a local maximum above the threshold; mark it as a blob center.`,
                    dog,
                    new Map([[`${r},${c}`, "sorted"]]),
                    { row: r, col: c, value, blobs: blobs.length },
                );
            }
        }
    }

    const blobStates = new Map<string, EntityState>(
        blobs.map(([r, c]) => [`${r},${c}`, "sorted"] as [string, EntityState]),
    );
    yield emit(
        6,
        `Done: ${blobs.length} blob center(s) at ${blobs.map(([r, c]) => `(${r},${c})`).join(", ") || "(none)"}.`,
        dog,
        blobStates,
        { blobs: blobs.length },
    );
}

/** The difference-of-Gaussians module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Subtract a wide blur from a narrow blur and flat areas cancel while detail at the narrow scale survives. The result is a band-pass image: bright where a feature is smaller than the wide blur and larger than the narrow one. Blob centers are simply the local maxima of that band-pass response.",
        invariants: [
            "Both blurred images are normalized weighted averages, so D is invariant to a constant offset.",
            "D has zero response in regions that are flat at both scales.",
            "Every accepted blob is a strict local maximum above the threshold.",
        ],
        correctness:
            "A normalized Gaussian blur is a low-pass filter whose cutoff shrinks as σ grows. Subtracting the two low-pass results leaves the band between their cutoffs, which is the scale of features comparable to σ1..σ2. For a bright compact blob, the narrow blur stays near the peak while the wide blur pulls in surrounding darker pixels, so D peaks at the center and falls off in every direction. Requiring a strict local maximum therefore isolates one point per blob and rejects edges, where the response is not maximal across the edge.",
        complexityRationale:
            "Each blur costs one pass per pixel over a k×k support, with k proportional to σ, so the two blurs are O(W·H·k²). The difference and the local-maximum scan are linear. Three W×H maps are stored.",
        uses: [
            "Scale-space keypoint detection in SIFT and SURF",
            "Spot detection in microscopy and astronomy",
            "Fast approximation of Laplacian-of-Gaussian filtering",
        ],
        references: [
            "Marr, D. and Hildreth, E., 'Theory of edge detection', Proceedings of the Royal Society B 207 (1980)",
            "Lowe, D., 'Distinctive image features from scale-invariant keypoints', IJCV 60 (2004)",
            "Szeliski, R., Computer Vision: Algorithms and Applications, Springer",
        ],
        workedExample:
            "For a 3×3 bright square of intensity 9 on a dark background, the narrow blur stays close to 9 at the center while the wide blur mixes in the surrounding zeros and drops to about 3. D at the center is therefore around 6, larger than at every neighbor, so the center is accepted. On a straight edge the narrow and wide blurs differ across the edge but not along it, so no pixel is a strict 2D maximum.",
    },

    id: "difference-of-gaussians",
    name: "Difference of Gaussians (Blob Detection)",
    category: "computer-vision",
    complexity: { time: "O(W·H·k²)", space: "O(W·H)" },
    defaultInput: { image: DEFAULT_IMAGE, sigma1: 1, sigma2: 2, threshold: 0.5 },
    visualType: "grid",
    run,
    pseudocode: [
        "blur I with Gaussian σ1 -> A",
        "blur I with Gaussian σ2 -> B",
        "for each pixel p",
        "D[p] <- A[p] - B[p]",
        "if D[p] > threshold and D[p] is a local maximum",
        "mark p as a blob center",
        "done: blob centers are the detected keypoints",
    ],
};

export default module;
