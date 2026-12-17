/**
 * sobel-edge-detection.ts - Sobel Edge Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Sobel operator estimates the image gradient with two separable 3x3
 * kernels that smooth along one axis while differentiating along the other:
 *
 *   Gx = [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]]
 *   Gy = [[-1,-2,-1], [ 0, 0, 0], [ 1, 2, 1]]
 *
 * For each pixel the neighborhood is convolved with both kernels, giving the
 * horizontal and vertical derivatives gx and gy. The gradient magnitude
 * sqrt(gx^2 + gy^2) is large where the intensity changes quickly, which is
 * where edges are, and the direction atan2(gy, gx) points across the edge. The
 * border uses clamped (replicated) coordinates so every pixel gets a value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H) for a W by H image, nine taps per pixel
 *   Space: O(W · H) for the gradient magnitude image
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per pixel, labeled with the gradient magnitude.
 *   - The pixel being processed is YELLOW (comparing); strong edges are PINK
 *     (highlight); other processed pixels are BLUE (visited).
 *   - meta carries the gx, gy, magnitude, and direction images plus the count
 *     of edge pixels.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [10, 10, 10, 200, 200],
    [10, 10, 10, 200, 200],
    [10, 10, 10, 200, 200],
    [10, 10, 10, 200, 200],
    [10, 10, 10, 200, 200],
];
const DEFAULT_THRESHOLD = 100;

const KX = [
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1],
];
const KY = [
    [-1, -2, -1],
    [0, 0, 0],
    [1, 2, 1],
];

function normalize(input: unknown): { image: Image; threshold: number } {
    const task = (input as { image?: unknown; threshold?: unknown } | null) ?? {};
    const image: Image = [];
    if (Array.isArray(task.image)) {
        for (const row of task.image) {
            if (!Array.isArray(row)) continue;
            image.push(row.map((value) => Math.max(0, Math.min(255, Number(value) || 0))));
            if (image.length >= 8) break;
        }
    }
    const width = image[0]?.length ?? 0;
    const trimmed = image.filter((row) => row.length === width).map((row) => row.slice(0, 8));
    const threshold = Number.isFinite(task.threshold)
        ? Math.max(0, Number(task.threshold))
        : DEFAULT_THRESHOLD;
    if (trimmed.length === 0 || width === 0) {
        return { image: DEFAULT_IMAGE.map((row) => [...row]), threshold };
    }
    return { image: trimmed, threshold };
}

const round2 = (value: number): number => Number(value.toFixed(2));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { image, threshold } = normalize(input);
    const height = image.length;
    const width = image[0]?.length ?? 0;
    const gxImage: number[][] = Array.from({ length: height }, () =>
        new Array<number>(width).fill(0),
    );
    const gyImage: number[][] = Array.from({ length: height }, () =>
        new Array<number>(width).fill(0),
    );
    const magnitude: number[][] = Array.from({ length: height }, () =>
        new Array<number>(width).fill(0),
    );
    const direction: number[][] = Array.from({ length: height }, () =>
        new Array<number>(width).fill(0),
    );
    const processed = new Set<string>();
    let current = -1;
    let edges = 0;
    let step = 0;

    const at = (row: number, col: number): number =>
        image[Math.min(height - 1, Math.max(0, row))]?.[Math.min(width - 1, Math.max(0, col))] ?? 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < height; row += 1) {
            for (let col = 0; col < width; col += 1) {
                const index = row * width + col;
                const value = magnitude[row]?.[col] ?? 0;
                let state: EntityState = "idle";
                if (index === current) state = "comparing";
                else if (processed.has(`${row},${col}`))
                    state = value > threshold ? "highlight" : "visited";
                entities.push({
                    id: `pixel-${row}-${col}`,
                    type: "cell",
                    label: round2(value).toFixed(1),
                    value: round2(value),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, intensity: at(row, col) },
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
                rows: height,
                cols: width,
                threshold,
                gx: gxImage.map((row) => row.map(round2)),
                gy: gyImage.map((row) => row.map(round2)),
                magnitude: magnitude.map((row) => row.map(round2)),
                direction: direction.map((row) => row.map((value) => round2(value))),
                edges,
                ...extra,
            },
        };
    };

    yield frame(`Read a ${width} by ${height} grayscale image with threshold ${threshold}.`, 0);

    for (let row = 0; row < height; row += 1) {
        for (let col = 0; col < width; col += 1) {
            current = row * width + col;
            yield frame(`Pixel (${row}, ${col}) with clamped 3x3 neighborhood.`, 1, { row, col });

            let gx = 0;
            for (let ky = -1; ky <= 1; ky += 1) {
                for (let kx = -1; kx <= 1; kx += 1)
                    gx += (KX[ky + 1]![kx + 1] as number) * at(row + ky, col + kx);
            }
            gxImage[row]![col] = gx;
            yield frame(`gx = ${gx} from the horizontal kernel.`, 2, { row, col, gx });

            let gy = 0;
            for (let ky = -1; ky <= 1; ky += 1) {
                for (let kx = -1; kx <= 1; kx += 1)
                    gy += (KY[ky + 1]![kx + 1] as number) * at(row + ky, col + kx);
            }
            gyImage[row]![col] = gy;
            yield frame(`gy = ${gy} from the vertical kernel.`, 3, { row, col, gy });

            const mag = Math.hypot(gx, gy);
            magnitude[row]![col] = mag;
            yield frame(`magnitude = sqrt(${gx}^2 + ${gy}^2) = ${round2(mag)}.`, 4, {
                row,
                col,
                magnitude: round2(mag),
            });

            const angle = Math.atan2(gy, gx);
            direction[row]![col] = angle;
            processed.add(`${row},${col}`);
            if (mag > threshold) edges += 1;
            yield frame(
                `direction = atan2(${gy}, ${gx}) = ${round2(angle)} rad; ${mag > threshold ? "above" : "below"} threshold, ${edges} edge pixel(s).`,
                4,
                { row, col, direction: round2(angle), edge: mag > threshold },
            );
        }
    }

    current = -1;
    yield frame(
        `Done: ${edges} edge pixel(s) above ${threshold} in the ${width} by ${height} magnitude image.`,
        5,
        { edges },
    );
}

const module: AlgorithmModule = {
    id: "sobel-edge-detection",
    name: "Sobel Edge Detection",
    category: "computer-vision",
    complexity: { time: "O(W · H)", space: "O(W · H)" },
    defaultInput: { image: DEFAULT_IMAGE, threshold: DEFAULT_THRESHOLD },
    visualType: "grid",
    run,
    pseudocode: [
        "read the grayscale image",
        "for each pixel with a clamped neighborhood",
        "gx <- sum of the horizontal Sobel kernel times the neighborhood",
        "gy <- sum of the vertical Sobel kernel times the neighborhood",
        "magnitude <- sqrt(gx^2 + gy^2); direction <- atan2(gy, gx); mark an edge when magnitude exceeds the threshold",
        "done: report the gradient magnitude image",
    ],
    education: {
        intuition:
            "An edge is a place where brightness changes fast, and a derivative measures exactly that. Instead of a raw difference, Sobel averages over three neighbors in the smoothing direction and subtracts on the other side, so a single noisy pixel cannot fake an edge. Doing this twice, once per axis, gives a gradient vector whose length says how sharp the edge is and whose angle says which way it runs.",
        invariants: [
            "A constant image has zero gradient everywhere, since each kernel sums to zero.",
            "The magnitude is nonnegative and the direction lies in (-pi, pi].",
            "Swapping the image axes swaps gx and gy and reflects the direction.",
            "The kernels are separable: Gx is a smoothing column times a difference row.",
        ],
        correctness:
            "Convolution with a kernel that sums to zero annihilates constants, so flat regions produce gx = gy = 0. Along a step edge the difference taps see the jump while the smoothing taps average it, so the response is proportional to the contrast and peaks at the edge. The gradient vector (gx, gy) is the discrete estimate of the image gradient, and its magnitude and angle are the polar form of that estimate. The test convolves the image independently, compares the whole magnitude image, and checks the constant-image and step-edge properties.",
        complexityRationale:
            "Each pixel applies two 3x3 kernels, nine multiply-adds each, so the work is a constant per pixel and linear in the number of pixels. The gradient images each hold one value per pixel.",
        uses: [
            "Edge maps for object detection and segmentation pipelines",
            "Feature extraction feeding corner detectors and descriptors",
            "Document and OCR preprocessing",
            "Medical and industrial inspection where boundaries matter",
        ],
        references: [
            "R. Gonzalez and R. Woods, Digital Image Processing, Chapter 10",
            "I. Sobel, 'Camera models and machine perception', Stanford AI Memo, 1970",
            "J. Canny, 'A computational approach to edge detection', IEEE Transactions on Pattern Analysis and Machine Intelligence, 1986",
        ],
        workedExample:
            "On the 5x5 image with a vertical step from 10 to 200, the pixel just left of the boundary sees 10 on its left and 200 on its right in every row. The horizontal kernel weights the right column by +1, +2, +1 and the left column by -1, -2, -1, so gx = (200 - 10) * (1 + 2 + 1) = 760, while the vertical kernel gives gy = 0 because each column is constant. The magnitude is 760 and the direction is 0 radians, pointing horizontally across the vertical edge.",
    },
};

export default module;
