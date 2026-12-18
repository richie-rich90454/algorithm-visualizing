/**
 * slic-superpixels.ts – Simple Linear Iterative Clustering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SLIC segments an image into compact, nearly uniform superpixels. It seeds K
 * cluster centers on a regular grid, nudges each seed to a nearby low-gradient
 * pixel, then alternates two steps: assign pixels in a limited 2S x 2S window
 * to the nearest center under a distance that mixes intensity and position,
 * and move each center to the mean of its pixels. The local window is what
 * keeps SLIC linear in the number of pixels rather than quadratic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * pixels) – each pixel is examined by a few centers
 *   Space: O(pixels) for labels and distances
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cluster seeds are RED (pivot).
 *   - Assigned pixels are GREEN (sorted); unassigned pixels stay gray.
 *   - The current scan frame marks candidate pixels YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every pixel ends up with exactly one label.
 *   - Each center is the mean of its assigned pixels after the update.
 *   - Spatial distance is scaled by m/S so it is comparable to intensity.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const ROWS = 12;
const COLS = 12;
const K = 9;
const ITERATIONS = 4;
const M = 10;

const DEFAULT_IMAGE: number[][] = Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: COLS }, (_, c) => {
        const base = c < 6 ? 40 : 190;
        return Math.max(0, Math.min(255, base + (r - 6) * 5 + ((r * 7 + c * 5) % 9) - 4));
    }),
);

type Center = { row: number; col: number; value: number };

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function gradient(image: number[][], r: number, c: number): number {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const gx =
        (image[r]?.[clamp(c + 1, 0, cols - 1)] ?? 0) - (image[r]?.[clamp(c - 1, 0, cols - 1)] ?? 0);
    const gy =
        (image[clamp(r + 1, 0, rows - 1)]?.[c] ?? 0) - (image[clamp(r - 1, 0, rows - 1)]?.[c] ?? 0);
    return gx * gx + gy * gy;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            image?: number[][];
            clusters?: number;
            iterations?: number;
            m?: number;
        } | null) ?? {};
    const image = task.image ?? DEFAULT_IMAGE;
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const clusters =
        typeof task.clusters === "number"
            ? Math.min(rows * cols, Math.max(1, Math.floor(task.clusters)))
            : K;
    const iterations =
        typeof task.iterations === "number"
            ? Math.min(20, Math.max(1, Math.floor(task.iterations)))
            : ITERATIONS;
    const m = typeof task.m === "number" && task.m > 0 ? task.m : M;
    if (rows === 0 || cols === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "Empty image – no pixels to cluster.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { rows, cols },
        };
        return;
    }
    const s = Math.sqrt((rows * cols) / clusters);

    const gridRows = Math.max(1, Math.round(Math.sqrt(clusters)));
    const gridCols = Math.max(1, Math.ceil(clusters / gridRows));

    let centers: Center[] = [];
    for (let gr = 0; gr < gridRows; gr += 1) {
        for (let gc = 0; gc < gridCols; gc += 1) {
            if (centers.length >= clusters) break;
            const row = clamp(Math.floor((gr + 0.5) * (rows / gridRows)), 0, rows - 1);
            const col = clamp(Math.floor((gc + 0.5) * (cols / gridCols)), 0, cols - 1);
            centers.push({ row, col, value: image[row]?.[col] ?? 0 });
        }
    }

    let labels: number[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => -1),
    );
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        centersNow: Center[],
        labelsNow: number[][],
        meta: Record<string, MetaValue> = {},
        scanning = false,
    ): VisualFrame => {
        const seedAt = new Map<string, number>();
        centersNow.forEach((center, k) => seedAt.set(`${center.row},${center.col}`, k));
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const label = labelsNow[r]?.[c] ?? -1;
                const seed = seedAt.get(`${r},${c}`);
                const state: EntityState =
                    seed !== undefined
                        ? "pivot"
                        : scanning
                          ? "comparing"
                          : label >= 0
                            ? "sorted"
                            : "unvisited";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: label >= 0 ? String(label) : String(Math.round(image[r]?.[c] ?? 0)),
                    value: Math.round(image[r]?.[c] ?? 0),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: r,
                        col: c,
                        intensity: image[r]?.[c] ?? 0,
                        label,
                        seed: seed ?? -1,
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows,
                cols,
                s: Number(s.toFixed(4)),
                m,
                centers: centersNow.map((center) => [
                    center.row,
                    center.col,
                    Number(center.value.toFixed(6)),
                ]),
                labels: labelsNow.map((row) => [...row]),
                ...meta,
            },
        };
    };

    const labelSeedCells = (labelsNow: number[][], centersNow: Center[]): number[][] => {
        const out = labelsNow.map((row) => [...row]);
        centersNow.forEach((center, k) => {
            const r = Math.round(center.row);
            const c = Math.round(center.col);
            if (out[r]?.[c] !== undefined) (out[r] as number[])[c] = k;
        });
        return out;
    };

    yield snapshot(
        "Sample K initial cluster centers on a regular grid.",
        0,
        centers,
        labelSeedCells(labels, centers),
    );

    centers = centers.map((center) => {
        let best = center;
        let bestGradient = Infinity;
        for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
                const r = clamp(center.row + dr, 0, rows - 1);
                const c = clamp(center.col + dc, 0, cols - 1);
                const g = gradient(image, r, c);
                if (g < bestGradient) {
                    bestGradient = g;
                    best = { row: r, col: c, value: image[r]?.[c] ?? 0 };
                }
            }
        }
        return best;
    });
    yield snapshot(
        "Move each center to the lowest-gradient pixel nearby.",
        1,
        centers,
        labelSeedCells(labels, centers),
    );

    for (let it = 0; it < iterations; it += 1) {
        yield snapshot(
            `Iteration ${it + 1}: S = ${s.toFixed(2)}, begin the assign-update round.`,
            2,
            centers,
            labelSeedCells(labels, centers),
        );

        yield snapshot(
            `Iteration ${it + 1}: scan a 2S x 2S window around each of the ${centers.length} centers.`,
            3,
            centers,
            labelSeedCells(labels, centers),
            { windows: centers.length },
            true,
        );

        const distances: number[][] = Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => Infinity),
        );
        const nextLabels: number[][] = Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => -1),
        );
        centers.forEach((center, k) => {
            const r0 = clamp(Math.floor(center.row - s), 0, rows - 1);
            const r1 = clamp(Math.ceil(center.row + s), 0, rows - 1);
            const c0 = clamp(Math.floor(center.col - s), 0, cols - 1);
            const c1 = clamp(Math.ceil(center.col + s), 0, cols - 1);
            for (let r = r0; r <= r1; r += 1) {
                for (let c = c0; c <= c1; c += 1) {
                    const dI = (image[r]?.[c] ?? 0) - center.value;
                    const dx = c - center.col;
                    const dy = r - center.row;
                    const d = dI * dI + (m / s) ** 2 * (dx * dx + dy * dy);
                    if (d < (distances[r]?.[c] ?? Infinity)) {
                        (distances[r] as number[])[c] = d;
                        (nextLabels[r] as number[])[c] = k;
                    }
                }
            }
        });
        labels = nextLabels;
        let energy = 0;
        for (const row of distances) for (const d of row) if (Number.isFinite(d)) energy += d;

        yield snapshot(
            `Iteration ${it + 1}: every pixel takes its nearest center's label.`,
            4,
            centers,
            labels,
            {
                energy: Number(energy.toFixed(4)),
            },
        );

        yield snapshot(
            `Iteration ${it + 1}: D = dI^2 + (m/S)^2 * dXY^2 with m = ${m}.`,
            5,
            centers,
            labels,
            { m, s: Number(s.toFixed(4)) },
        );

        const sums = centers.map(() => ({ row: 0, col: 0, value: 0, count: 0 }));
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const k = labels[r]?.[c] ?? -1;
                if (k < 0) continue;
                const acc = sums[k] as { row: number; col: number; value: number; count: number };
                acc.row += r;
                acc.col += c;
                acc.value += image[r]?.[c] ?? 0;
                acc.count += 1;
            }
        }
        centers = centers.map((center, k) => {
            const acc = sums[k] as { row: number; col: number; value: number; count: number };
            if (acc.count === 0) return center;
            return {
                row: acc.row / acc.count,
                col: acc.col / acc.count,
                value: acc.value / acc.count,
            };
        });

        yield snapshot(
            `Iteration ${it + 1}: centers move to the mean of their pixels.`,
            6,
            centers,
            labels,
        );
    }

    yield snapshot("Done: compact, nearly uniform superpixels.", 7, centers, labels);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A superpixel is a small patch that behaves like one pixel for later processing. SLIC gets there by running a restricted form of k-means: centers live in a combined space of intensity and position, and each pixel only competes for the handful of centers whose grid cells are nearby. That restriction makes the cost linear while still producing tight, regular regions.",
        invariants: [
            "Every pixel receives at most one label per assignment pass.",
            "A center's window has side 2S, so only a constant number of centers can see any pixel.",
            "After the update, each center is the arithmetic mean of its assigned pixels.",
        ],
        correctness:
            "The assignment step chooses, for each pixel, the center minimizing D among those whose window contains it, so no pixel keeps a label that is worse than an available alternative. The update step replaces each center by the mean of its members, which minimizes the sum of squared distances for that fixed assignment. Repeating the two steps reduces the objective until it stabilizes. The window size 2S is large enough to contain the true nearest center under the regularity of the grid initialization, so the restriction rarely changes the outcome while bounding the work.",
        complexityRationale:
            "There are K centers and each scans a window of about (2S)^2 = 4 * pixels / K positions, so one iteration touches O(pixels) pixel-center pairs. Labels and distances need O(pixels) space, and the fixed iteration count keeps the total linear.",
        uses: [
            "Preprocessing for segmentation, stereo, and optical flow",
            "Reducing image size for graph-based vision pipelines",
            "Interactive region grouping in photo editors",
        ],
        references: [
            "Achanta et al., SLIC Superpixels Compared to State-of-the-Art Superpixel Methods, IEEE TPAMI (2012)",
            "Achanta et al., SLIC Superpixels, EPFL Technical Report (2010)",
        ],
        workedExample:
            "On a 4x4 image with four clusters, S = 2, so each seed scans a 4x4 window twice as wide as the seed spacing. A pixel at intensity 50 next to a seed of value 45 and another of value 200 prefers the first center because the intensity term dI^2 dominates the scaled spatial term.",
    },
    id: "slic-superpixels",
    name: "SLIC Superpixels",
    category: "geometry",
    complexity: { time: "O(iterations * pixels)", space: "O(pixels)" },
    defaultInput: { image: DEFAULT_IMAGE, clusters: K, iterations: ITERATIONS, m: M },
    visualType: "grid",
    run,
    pseudocode: [
        "sample K initial cluster centers on a regular grid",
        "move each center to the lowest-gradient pixel nearby",
        "set S = sqrt(N / K) and repeat for a fixed number of rounds",
        "for each center, scan pixels in its 2S x 2S window",
        "assign each pixel to the center with the smallest distance D",
        "D combines intensity difference and scaled spatial distance",
        "recompute each center as the mean of its assigned pixels",
        "done: compact, nearly uniform superpixels",
    ],
};

export default module;
