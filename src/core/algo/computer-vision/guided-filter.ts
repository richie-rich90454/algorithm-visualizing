/**
 * guided-filter.ts - Guided Filter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The guided filter is an edge-preserving smoother. Around each pixel it fits
 * a local linear model q = a·I + b of the output against a guidance image I,
 * choosing a and b so that q stays close to the input p while being smooth in
 * I. The least-squares solution is
 *
 *   a = cov(I, p) / (var(I) + eps)
 *   b = mean(p) - a · mean(I)
 *   q = mean(a) · I + mean(b)
 *
 * where every mean is a box average over the window. A large eps forces a to
 * zero and the filter falls back to smoothing; a large local variance pushes a
 * toward one and edges survive.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W · H · r²) with direct box means of radius r
 *   Space: O(W · H) for the working images
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per pixel; the label is the current stage's value.
 *   - The pixel being solved is YELLOW (comparing).
 *   - Values computed in earlier stages are GREEN (sorted).
 *   - meta carries every intermediate image.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    image: number[][];
    radius: number;
    eps: number;
}

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [10, 10, 10, 80, 80],
    [10, 12, 10, 80, 82],
    [10, 10, 11, 80, 80],
    [12, 10, 10, 82, 80],
    [10, 11, 10, 80, 81],
];

function normalize(input: unknown): Task {
    const task = (input as { image?: unknown; radius?: unknown; eps?: unknown } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? (task.image as unknown[][]) : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image = raw
        .slice(0, 16)
        .map((row) => Array.from({ length: Math.min(cols, 16) }, (_, col) => Number(row?.[col] ?? 0)));
    const radius =
        typeof task.radius === "number" && Number.isFinite(task.radius)
            ? Math.max(0, Math.min(3, Math.trunc(task.radius)))
            : 1;
    const eps =
        typeof task.eps === "number" && Number.isFinite(task.eps) && task.eps >= 0
            ? Math.min(1e6, task.eps)
            : 400;
    return { image, radius, eps };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { image, radius, eps } = normalize(input);
    const rows = image.length;
    const cols = image[0]?.length ?? 1;
    const at = (source: Image, r: number, c: number): number =>
        source[Math.max(0, Math.min(rows - 1, r))]?.[Math.max(0, Math.min(cols - 1, c))] ?? 0;

    const boxMean = (source: Image): Image => {
        const out: Image = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                let sum = 0;
                let count = 0;
                for (let dr = -radius; dr <= radius; dr += 1) {
                    for (let dc = -radius; dc <= radius; dc += 1) {
                        sum += at(source, r + dr, c + dc);
                        count += 1;
                    }
                }
                out[r]![c] = sum / count;
            }
        }
        return out;
    };

    const meanI = boxMean(image);
    const meanP = boxMean(image);
    const corrI = boxMean(image.map((row) => row.map((v) => v * v)));
    const corrIp = boxMean(image.map((row) => row.map((v) => v * v)));
    const varI: Image = meanI.map((row, r) => row.map((v, c) => v * v));
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            varI[r]![c] = (corrI[r]?.[c] ?? 0) - (meanI[r]?.[c] ?? 0) ** 2;
        }
    }
    const covIp: Image = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (corrIp[r]?.[c] ?? 0) - (meanI[r]?.[c] ?? 0) * (meanP[r]?.[c] ?? 0)),
    );
    const a: Image = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const b: Image = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

    let active = -1;
    let display: Image = image;
    let stepNumber = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const value = display[row]?.[col] ?? 0;
                let state: EntityState = "sorted";
                if (row * cols + col === active) state = "comparing";
                else if (line === 0) state = "unvisited";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: value.toFixed(2),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                radius,
                eps,
                meanI,
                meanP,
                varI,
                covIp,
                a,
                b,
                q: display,
                ...extra,
            },
        };
    };

    yield frame(`Read a ${cols} by ${rows} image with radius ${radius} and regularization ${eps}.`, 0);

    display = meanI;
    yield frame("meanI and meanP are box averages of the image over the window.", 1, {
        meanI: meanI.map((row) => row.map((v) => Number(v.toFixed(6)))),
    });

    display = corrI;
    yield frame("corrI and corrIp are box averages of I·I and I·p.", 2, {
        corrI: corrI.map((row) => row.map((v) => Number(v.toFixed(6)))),
    });

    display = varI;
    yield frame(`varI = corrI - meanI² and covIp = corrIp - meanI·meanP; regularization ${eps}.`, 3, {
        varI: varI.map((row) => row.map((v) => Number(v.toFixed(6)))),
        covIp: covIp.map((row) => row.map((v) => Number(v.toFixed(6)))),
    });

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            active = r * cols + c;
            a[r]![c] = (covIp[r]?.[c] ?? 0) / ((varI[r]?.[c] ?? 0) + eps);
            display = a;
            yield frame(`a[${r}][${c}] = ${(covIp[r]?.[c] ?? 0).toFixed(4)} / (${(varI[r]?.[c] ?? 0).toFixed(4)} + ${eps}) = ${(a[r]?.[c] ?? 0).toFixed(6)}.`, 4, {
                row: r,
                col: c,
            });
        }
    }

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            active = r * cols + c;
            b[r]![c] = (meanP[r]?.[c] ?? 0) - (a[r]?.[c] ?? 0) * (meanI[r]?.[c] ?? 0);
            display = b;
            yield frame(`b[${r}][${c}] = meanP - a·meanI = ${(b[r]?.[c] ?? 0).toFixed(6)}.`, 5, { row: r, col: c });
        }
    }

    active = -1;
    const meanA = boxMean(a);
    const meanB = boxMean(b);
    const q: Image = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (meanA[r]?.[c] ?? 0) * (image[r]?.[c] ?? 0) + (meanB[r]?.[c] ?? 0)),
    );
    display = q;
    yield frame("q = boxMean(a)·I + boxMean(b): the filtered image.", 6, {
        meanA: meanA.map((row) => row.map((v) => Number(v.toFixed(6)))),
        meanB: meanB.map((row) => row.map((v) => Number(v.toFixed(6)))),
        q: q.map((row) => row.map((v) => Number(v.toFixed(6)))),
    });

    yield frame("Done: the output follows the guidance edges while smoothing flat regions.", 7, {
        q: q.map((row) => row.map((v) => Number(v.toFixed(6)))),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the window as a small patch where the output is allowed to be a straight-line function of the guidance. Fitting that line by least squares gives a slope that is large where the guidance varies a lot, so textured or edge pixels keep their contrast, and small where it is flat, so smooth regions average out. Averaging the per-pixel lines and evaluating them gives a result that is both smooth and edge-aware.",
        invariants: [
            "a equals covIp / (varI + eps) at every pixel.",
            "b equals meanP - a·meanI at every pixel.",
            "The final output is meanA·I + meanB.",
            "With constant guidance, a is zero and the output is the box mean of the input.",
        ],
        correctness:
            "Within a window the model q = a·I + b minimizes the sum of (q - p)² plus eps·a². Setting the derivatives to zero gives the two normal equations mean(q) = mean(p) and mean(q·I) = mean(p·I), whose solution is exactly a = cov(I,p)/(var(I)+eps) and b = mean(p) - a·mean(I). Computing a and b per pixel and averaging them reproduces the same minimizing linear model with the window overlap accounted for, so q is the stationary point of the guided-filter energy.",
        complexityRationale:
            "Each box mean touches every pixel and each of the (2r+1)² window offsets, so one pass is O(W·H·r²). The filter performs a constant number of such passes, and keeps a constant number of W·H images, giving O(W·H) space.",
        uses: [
            "Edge-aware denoising and detail enhancement",
            "Matting, dehazing, and joint upsampling of depth or segmentation",
            "Fast approximation of the bilateral filter",
            "Base-detail decomposition in computational photography",
        ],
        references: [
            "K. He, J. Sun, X. Tang, 'Guided Image Filtering', ECCV 2010",
            "K. He, J. Sun, X. Tang, 'Guided Image Filtering', IEEE TPAMI 2013",
            "R. Szeliski, Computer Vision: Algorithms and Applications, edge-preserving filtering",
        ],
        workedExample:
            "In a flat window of four values 10, 10, 10, 10 the mean is 10, the variance is 0, so a = 0/(0 + 400) = 0 and b = 10. The output is 10 everywhere. In a window straddling an edge, say 10, 10, 80, 80, the mean is 45 and the variance is 1225, so a = 1225/1625 ≈ 0.754 and b ≈ 45 - 0.754·45 ≈ 11.1; the output then changes by about 0.754 per unit of guidance, preserving most of the edge contrast.",
    },
    id: "guided-filter",
    name: "Guided Filter",
    category: "computer-vision",
    complexity: { time: "O(W·H·r²)", space: "O(W·H)" },
    defaultInput: { image: DEFAULT_IMAGE.map((row) => [...row]), radius: 1, eps: 400 },
    visualType: "grid",
    run,
    pseudocode: [
        "read guidance I, input p, radius r, and regularization eps",
        "meanI <- box mean of I; meanP <- box mean of p",
        "corrI <- box mean of I·I; corrIp <- box mean of I·p",
        "varI <- corrI - meanI²; covIp <- corrIp - meanI·meanP",
        "a <- covIp / (varI + eps)",
        "b <- meanP - a·meanI",
        "q <- box mean of a · I + box mean of b",
        "done: report the filtered image",
    ],
};

export default module;
