/**
 * hog-descriptor.ts - Histogram of Oriented Gradients
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HOG describes an image patch by the distribution of edge directions. For
 * every pixel the central difference gives a gradient (gx, gy); its magnitude
 * votes into an orientation bin of the cell that contains the pixel. Cells are
 * grouped into overlapping 2×2 blocks, each block vector is L2-normalized, and
 * the normalized blocks are concatenated into the descriptor. Normalization is
 * what makes the descriptor robust to lighting changes, and the cell grid is
 * what gives it tolerance to small translations.
 *
 * Orientation is unsigned: an edge at 200 degrees is the same edge as one at
 * 20 degrees, so angles are reduced modulo 180 before binning.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W * H + cells * bins) for the gradients and normalization
 *   Space: O(cells * bins) for the histograms and descriptor
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per (cell, orientation bin), labeled with its accumulated
 *     magnitude.
 *   - The bin receiving the current vote is YELLOW (comparing).
 *   - Bins of the block being normalized are PINK (highlight); finished
 *     blocks are GREEN (sorted).
 *   - meta carries the descriptor and per-block norms.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    image: number[][];
    cellSize: number;
    bins: number;
}

const DEFAULT_IMAGE: number[][] = [
    [0, 0, 8, 8, 16, 16, 24, 24],
    [0, 2, 8, 10, 16, 18, 24, 26],
    [4, 4, 12, 12, 20, 20, 28, 28],
    [4, 6, 12, 14, 20, 22, 28, 30],
    [32, 32, 40, 40, 48, 48, 16, 16],
    [32, 34, 40, 42, 48, 50, 16, 18],
    [36, 36, 44, 44, 12, 12, 20, 20],
    [36, 38, 44, 46, 12, 14, 20, 22],
];

const EPSILON = 1e-6;

function normalize(input: unknown): Task {
    const task = (input as { image?: unknown; cellSize?: unknown; bins?: unknown } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? (task.image as unknown[][]) : DEFAULT_IMAGE;
    const width = Math.max(1, raw[0]?.length ?? 1);
    const image = raw.map((row) =>
        Array.from({ length: width }, (_, col) => Number(Array.isArray(row) ? row[col] : 0) || 0),
    );
    const cellSize = Number.isFinite(task.cellSize) ? Math.max(1, Math.floor(Number(task.cellSize))) : 4;
    const bins = Number.isFinite(task.bins) ? Math.max(2, Math.min(18, Math.floor(Number(task.bins)))) : 9;
    return { image, cellSize, bins };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { image, cellSize, bins } = normalize(input);
    const height = image.length;
    const width = image[0]?.length ?? 1;
    const cellsX = Math.max(1, Math.ceil(width / cellSize));
    const cellsY = Math.max(1, Math.ceil(height / cellSize));
    const hist: number[][][] = Array.from({ length: cellsY }, () =>
        Array.from({ length: cellsX }, () => new Array<number>(bins).fill(0)),
    );
    const descriptor: number[] = [];
    const blockNorms: number[] = [];
    let activeBin = -1;
    let activeCell: [number, number] = [-1, -1];
    let blockBins = new Set<string>();
    let finishedBlocks = 0;
    let step = 0;

    const at = (r: number, c: number): number =>
        image[Math.max(0, Math.min(height - 1, r))]?.[Math.max(0, Math.min(width - 1, c))] ?? 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let cy = 0; cy < cellsY; cy += 1) {
            for (let cx = 0; cx < cellsX; cx += 1) {
                for (let b = 0; b < bins; b += 1) {
                    const key = `${cy},${cx},${b}`;
                    const value = hist[cy]?.[cx]?.[b] ?? 0;
                    let state: EntityState = "idle";
                    if (blockBins.has(key)) state = "highlight";
                    else if (cy * cellsX + cx < finishedBlocks) state = "sorted";
                    if (cy === activeCell[0] && cx === activeCell[1] && b === activeBin) state = "comparing";
                    entities.push({
                        id: `bin-${cy}-${cx}-${b}`,
                        type: "cell" as const,
                        label: value.toFixed(2),
                        value,
                        state,
                        x: 0,
                        y: 0,
                        width: 0,
                        height: 0,
                        metadata: { row: cy, col: cx, bin: b },
                    });
                }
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
                rows: cellsY,
                cols: cellsX,
                bins,
                descriptor: descriptor.map((v) => Number(v.toFixed(6))),
                blockNorms: blockNorms.map((v) => Number(v.toFixed(6))),
                blocks: Math.max(1, (cellsY - 1) * (cellsX - 1)),
                ...extra,
            },
        };
    };

    yield frame(`Read a ${width}×${height} image, ${cellSize}×${cellSize} cells, ${bins} orientation bins.`, 0, {
        cellsX,
        cellsY,
    });

    for (let r = 0; r < height; r += 1) {
        for (let c = 0; c < width; c += 1) {
            const gx = at(r, c + 1) - at(r, c - 1);
            const gy = at(r + 1, c) - at(r - 1, c);
            yield frame(`Pixel (${r}, ${c}): gx = ${gx}, gy = ${gy}.`, 1, { row: r, col: c, gx, gy });

            const magnitude = Math.hypot(gx, gy);
            const angle = ((Math.atan2(gy, gx) * 180) / Math.PI + 180) % 180;
            yield frame(
                `Magnitude ${magnitude.toFixed(3)}, orientation ${angle.toFixed(2)} degrees (unsigned).`,
                2,
                { row: r, col: c, magnitude, angle },
            );

            const bin = Math.min(bins - 1, Math.floor((angle / 180) * bins));
            yield frame(`Orientation bin ${bin} of ${bins}.`, 3, { row: r, col: c, bin });

            const cy = Math.floor(r / cellSize);
            const cx = Math.floor(c / cellSize);
            const cell = hist[cy]?.[cx];
            if (cell) cell[bin] = (cell[bin] ?? 0) + magnitude;
            activeBin = bin;
            activeCell = [cy, cx];
            yield frame(
                `Add ${magnitude.toFixed(3)} to bin ${bin} of cell (${cy}, ${cx}).`,
                4,
                { row: r, col: c, bin, magnitude },
            );
        }
    }

    activeBin = -1;
    activeCell = [-1, -1];
    const blockRows = Math.max(1, cellsY - 1);
    const blockCols = Math.max(1, cellsX - 1);
    for (let by = 0; by < blockRows; by += 1) {
        for (let bx = 0; bx < blockCols; bx += 1) {
            const ys = cellsY >= 2 ? [by, by + 1] : [0];
            const xs = cellsX >= 2 ? [bx, bx + 1] : [0];
            const vector: number[] = [];
            blockBins = new Set<string>();
            for (const cy of ys) {
                for (const cx of xs) {
                    for (let b = 0; b < bins; b += 1) {
                        vector.push(hist[cy]?.[cx]?.[b] ?? 0);
                        blockBins.add(`${cy},${cx},${b}`);
                    }
                }
            }
            yield frame(`Block (${by}, ${bx}): concatenate ${vector.length} histogram values.`, 5, {
                block: [by, bx],
            });

            let sumSquares = 0;
            for (const value of vector) sumSquares += value * value;
            yield frame(`Sum of squares = ${sumSquares.toFixed(4)}.`, 6, { block: [by, bx], sumSquares });

            const norm = Math.sqrt(sumSquares + EPSILON * EPSILON);
            const normalized = vector.map((value) => value / norm);
            yield frame(
                `Normalize by ${norm.toFixed(4)}: every block entry is divided by the vector norm.`,
                7,
                { block: [by, bx], norm },
            );

            descriptor.push(...normalized);
            blockNorms.push(norm);
            finishedBlocks += 1;
            blockBins = new Set();
            yield frame(
                `Append the ${normalized.length} normalized values to the descriptor.`,
                8,
                { block: [by, bx] },
            );
        }
    }

    yield frame(
        `Done: ${descriptor.length} descriptor values from ${blockNorms.length} block(s).`,
        9,
        { length: descriptor.length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Edges carry most of the shape information in an image, and their direction is more stable than their exact position. HOG accumulates gradient directions over small cells, so a few pixels of jitter barely change the histogram, and normalizes over blocks, so a change in contrast cancels out. The result is a descriptor that says 'this patch has strong vertical edges here and diagonal edges there' rather than remembering pixel values.",
        invariants: [
            "Every histogram entry is nonnegative because magnitudes are nonnegative.",
            "A pixel votes into exactly one bin of its own cell.",
            "Each normalized block has squared norm at most one, approaching one when the block is non-zero and epsilon is small.",
            "The descriptor length is (number of blocks) times (4 cells) times (bins).",
        ],
        correctness:
            "The gradient is the central difference approximation of the image derivative, and its direction is the edge normal. Binning by the angle modulo 180 groups opposite directions because an edge has no sign. Each pixel contributes its magnitude to exactly one bin, so the cell histogram is the weighted count of orientations in that cell. L2 normalization divides a block by the norm of its vector plus epsilon, which is scale invariant: multiplying the whole image by a positive constant multiplies numerator and norm alike and leaves the descriptor unchanged. Concatenating the blocks preserves every local histogram in a fixed order, so the descriptor is a deterministic function of the image.",
        complexityRationale:
            "One pass over W·H pixels computes a constant number of operations each. Normalizing visits each of the cells·bins histogram values once per block, and overlapping blocks repeat each cell at most four times, so the total is O(W·H + cells·bins). The histograms and descriptor are the only storage.",
        uses: [
            "Pedestrian and object detection with linear SVMs",
            "Feature extraction for image classification",
            "A classical baseline before deep convolutional features",
        ],
        references: [
            "N. Dalal, B. Triggs, 'Histograms of Oriented Gradients for Human Detection', CVPR 2005",
            "R. Szeliski, Computer Vision: Algorithms and Applications, Springer",
            "D. Lowe, 'Distinctive Image Features from Scale-Invariant Keypoints', IJCV 2004",
        ],
        workedExample:
            "On a vertical step from 0 to 32, the gradient points horizontally, so every boundary pixel votes into the bin near 0 degrees with magnitude 64 (the central difference spans two pixels). The left cell and the right cell each collect that vote, and after normalization the step's descriptor depends on the contrast ratio, not on the absolute brightness.",
    },
    id: "hog-descriptor",
    name: "HOG Descriptor",
    category: "computer-vision",
    complexity: { time: "O(W*H + cells*bins)", space: "O(cells*bins)" },
    defaultInput: { image: DEFAULT_IMAGE, cellSize: 4, bins: 9 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the image, the cell size, and the bin count",
        "for each pixel, take the central difference gradients gx and gy",
        "magnitude = hypot(gx, gy), angle = atan2(gy, gx) in degrees mod 180",
        "bin = floor(angle / (180 / bins)) mod bins",
        "add the magnitude to that bin of the pixel's cell",
        "for each 2x2 block of cells",
        "concatenate the four cell histograms into a block vector",
        "divide by sqrt(sum of squares + epsilon^2) to normalize it",
        "append the normalized block to the descriptor",
        "done: report the descriptor and its blocks",
    ],
};

export default module;
