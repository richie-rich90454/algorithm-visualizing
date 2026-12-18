/**
 * frangi-vesselness-filter.ts – Frangi Vesselness
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Vessels are bright ridges: dark in the direction across them and flat along
 * them. The Hessian at a pixel captures exactly that curvature. Frangi's
 * filter computes the two Hessian eigenvalues (|λ1| ≤ |λ2|) at several
 * Gaussian scales and scores a pixel as
 *
 *   Rb = |λ1| / |λ2|,   S = √(λ1² + λ2²)
 *   V  = exp(−Rb²/(2β²)) · (1 − exp(−S²/(2c²)))   when λ2 < 0
 *
 * and zero otherwise. Taking the maximum over scales gives the vesselness map.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(scales · pixels · kernel)
 *   Space: O(pixels)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pixel being measured is YELLOW (comparing).
 *   - Rejected pixels are RED (error).
 *   - Strong vessel responses are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A bright vessel on a dark background has a negative larger eigenvalue.
 *   - Blobness penalizes plate-like structures; structureness penalizes flat ones.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Default 10×10 image with a bright diagonal vessel. */
const DEFAULT_IMAGE = Array.from({ length: 10 }, (_, row) =>
    Array.from({ length: 10 }, (_, col) =>
        Math.abs(row - col) <= 1 ? 220 : 30 + ((row * 3 + col * 2) % 20),
    ),
);
/** Gaussian scales and Frangi constants. */
const SIGMAS = [1, 1.6];
const BETA = 0.5;
/** Detailed pixel frames per scale keeps the visualization readable. */
const PIXELS_PER_SCALE = 24;

/**
 * Normalized one-dimensional Gaussian kernel.
 *
 * @param sigma Standard deviation.
 * @returns Kernel weights from −radius to +radius.
 */
function gaussianKernel(sigma: number): number[] {
    const radius = Math.max(1, Math.ceil(3 * sigma));
    const weights: number[] = [];
    let sum = 0;
    for (let offset = -radius; offset <= radius; offset += 1) {
        const weight = Math.exp(-(offset * offset) / (2 * sigma * sigma));
        weights.push(weight);
        sum += weight;
    }
    return weights.map((weight) => weight / sum);
}

/**
 * Separable Gaussian blur with clamped borders.
 *
 * @param image Input intensities.
 * @param sigma Standard deviation.
 * @returns Blurred image of the same shape.
 */
function gaussianBlur(image: number[][], sigma: number): number[][] {
    const kernel = gaussianKernel(sigma);
    const radius = (kernel.length - 1) / 2;
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const clamp = (value: number, limit: number): number => Math.max(0, Math.min(limit, value));

    const horizontal = image.map((row) =>
        Array.from({ length: cols }, (_, col) => {
            let sum = 0;
            for (let k = -radius; k <= radius; k += 1) {
                sum += (kernel[k + radius] ?? 0) * (row[clamp(col + k, cols - 1)] ?? 0);
            }
            return sum;
        }),
    );

    return Array.from({ length: rows }, (_, row) =>
        Array.from({ length: cols }, (_, col) => {
            let sum = 0;
            for (let k = -radius; k <= radius; k += 1) {
                sum +=
                    (kernel[k + radius] ?? 0) * (horizontal[clamp(row + k, rows - 1)]?.[col] ?? 0);
            }
            return sum;
        }),
    );
}

/**
 * Grid cells for a numeric map.
 *
 * @param map Values by row and column.
 * @param states Optional visual overrides keyed by `row,col`.
 * @param format Label formatter.
 * @returns Cell entities.
 */
function makeCells(
    map: number[][],
    states: Map<string, EntityState>,
    format: (value: number) => string = (value) => String(Math.round(value)),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    map.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `pixel-${r}-${c}`,
                type: "cell" as const,
                label: format(value),
                value,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

/**
 * The Frangi Vesselness generator.
 *
 * @param input `{ image, sigmas }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: number[][]; sigmas?: number[] } | null) ?? {};
    const image = task.image ?? DEFAULT_IMAGE;
    const sigmas = task.sigmas ?? SIGMAS;
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const response: number[][] = Array.from({ length: rows }, () =>
        new Array<number>(cols).fill(0),
    );

    let step = 0;
    let frames = 0;
    const MAX_FRAMES = 300;

    const emit = function* (
        line: number,
        description: string,
        map: number[][],
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
        format?: (value: number) => string,
        force = false,
    ): Generator<VisualFrame, void, unknown> {
        if (!force && frames >= MAX_FRAMES) {
            return;
        }
        frames += 1;
        yield {
            stepNumber: step,
            entities: makeCells(map, states, format),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
        step += 1;
    };

    yield* emit(
        0,
        `Grayscale ${rows}×${cols} image with a bright diagonal vessel.`,
        image,
        new Map(),
        {},
        (value) => String(Math.round(value)),
    );

    for (const sigma of sigmas) {
        yield* emit(
            1,
            `Scale σ = ${sigma}: smooth the image with a Gaussian.`,
            image,
            new Map(),
            { sigma },
            (value) => String(Math.round(value)),
        );
        const blurred = gaussianBlur(image, sigma);
        yield* emit(1, `Smoothed image at σ = ${sigma}.`, blurred, new Map(), { sigma }, (value) =>
            String(Math.round(value)),
        );

        const hxx: number[][] = [];
        const hyy: number[][] = [];
        const hxy: number[][] = [];
        for (let r = 0; r < rows; r += 1) {
            hxx.push([]);
            hyy.push([]);
            hxy.push([]);
            for (let c = 0; c < cols; c += 1) {
                const left = blurred[r]?.[Math.max(0, c - 1)] ?? 0;
                const right = blurred[r]?.[Math.min(cols - 1, c + 1)] ?? 0;
                const center = blurred[r]?.[c] ?? 0;
                const up = blurred[Math.max(0, r - 1)]?.[c] ?? 0;
                const down = blurred[Math.min(rows - 1, r + 1)]?.[c] ?? 0;
                const upLeft = blurred[Math.max(0, r - 1)]?.[Math.max(0, c - 1)] ?? 0;
                const upRight = blurred[Math.max(0, r - 1)]?.[Math.min(cols - 1, c + 1)] ?? 0;
                const downLeft = blurred[Math.min(rows - 1, r + 1)]?.[Math.max(0, c - 1)] ?? 0;
                const downRight =
                    blurred[Math.min(rows - 1, r + 1)]?.[Math.min(cols - 1, c + 1)] ?? 0;
                hxx[r]?.push(left - 2 * center + right);
                hyy[r]?.push(up - 2 * center + down);
                hxy[r]?.push((downRight - downLeft - upRight + upLeft) / 4);
            }
        }
        yield* emit(
            2,
            `Second derivatives computed at σ = ${sigma}.`,
            hxx,
            new Map(),
            { sigma },
            (value) => value.toFixed(1),
        );

        const eigen: Array<{ r: number; c: number; l1: number; l2: number; s: number }> = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const a = hxx[r]?.[c] ?? 0;
                const b = hxy[r]?.[c] ?? 0;
                const d = hyy[r]?.[c] ?? 0;
                const root = Math.sqrt((a - d) * (a - d) + 4 * b * b);
                let l1 = (a + d - root) / 2;
                let l2 = (a + d + root) / 2;
                if (Math.abs(l1) > Math.abs(l2)) {
                    const swap = l1;
                    l1 = l2;
                    l2 = swap;
                }
                eigen.push({ r, c, l1, l2, s: Math.hypot(l1, l2) });
            }
        }
        const maxS = Math.max(...eigen.map((entry) => entry.s), 1e-9);
        const c = Math.max(1e-9, 0.5 * maxS);
        const order = [...eigen].sort((a, b) => b.s - a.s);
        const shown = order.slice(0, PIXELS_PER_SCALE);
        // Always show one accepted and one rejected pixel when they exist.
        const rejected = eigen.find((entry) => entry.l2 >= 0);
        const accepted = eigen.find((entry) => entry.l2 < 0);
        for (const representative of [accepted, rejected]) {
            if (
                representative &&
                !shown.some((entry) => entry.r === representative.r && entry.c === representative.c)
            ) {
                shown.push(representative);
            }
        }

        for (const entry of shown) {
            const key = `${entry.r},${entry.c}`;
            yield* emit(
                3,
                `Pixel (${entry.r + 1}, ${entry.c + 1}): Hessian [${(hxx[entry.r]?.[entry.c] ?? 0).toFixed(2)}, ${(hxy[entry.r]?.[entry.c] ?? 0).toFixed(2)}; ${(hxy[entry.r]?.[entry.c] ?? 0).toFixed(2)}, ${(hyy[entry.r]?.[entry.c] ?? 0).toFixed(2)}].`,
                image,
                new Map([[key, "comparing"]]),
                {
                    sigma,
                    row: entry.r,
                    col: entry.c,
                },
                (value) => String(Math.round(value)),
            );
            yield* emit(
                3,
                `Eigenvalues λ1 = ${entry.l1.toFixed(3)}, λ2 = ${entry.l2.toFixed(3)} (ordered by magnitude).`,
                image,
                new Map([[key, "active"]]),
                {
                    sigma,
                    l1: entry.l1,
                    l2: entry.l2,
                },
                (value) => String(Math.round(value)),
            );
            if (entry.l2 >= 0) {
                yield* emit(
                    4,
                    "Larger eigenvalue is not negative: reject this pixel.",
                    image,
                    new Map([[key, "error"]]),
                    {
                        sigma,
                        l2: entry.l2,
                    },
                    (value) => String(Math.round(value)),
                );
                continue;
            }
            const rb = Math.abs(entry.l1) / (Math.abs(entry.l2) + 1e-9);
            yield* emit(
                4,
                `Blobness ratio Rb = ${rb.toFixed(3)}.`,
                image,
                new Map([[key, "highlight"]]),
                {
                    sigma,
                    rb,
                },
                (value) => String(Math.round(value)),
            );
            const s = entry.s;
            yield* emit(
                4,
                `Structureness S = ${s.toFixed(3)}, c = ${c.toFixed(3)}.`,
                image,
                new Map([[key, "highlight"]]),
                {
                    sigma,
                    s,
                },
                (value) => String(Math.round(value)),
            );
            const vesselness =
                Math.exp(-(rb * rb) / (2 * BETA * BETA)) * (1 - Math.exp(-(s * s) / (2 * c * c)));
            const targetRow = response[entry.r];
            if (targetRow) {
                targetRow[entry.c] = Math.max(targetRow[entry.c] ?? 0, vesselness);
            }
            yield* emit(
                4,
                `Vesselness V = ${vesselness.toFixed(3)}.`,
                response,
                new Map([[key, "sorted"]]),
                {
                    sigma,
                    vesselness,
                },
                (value) => (value * 9).toFixed(0),
            );
        }

        yield* emit(
            4,
            `Scale σ = ${sigma} merged into the maximum response map.`,
            response,
            new Map(),
            { sigma },
            (value) => (value * 9).toFixed(0),
        );
    }

    yield* emit(
        5,
        "Return the multi-scale vesselness map.",
        response,
        new Map(),
        {},
        (value) => (value * 9).toFixed(0),
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A blood vessel is a bright ridge: the image changes sharply across it and barely at all along it. The eigenvalues of the Hessian describe that shape locally. A large negative eigenvalue across the ridge, a small one along it, and a strong overall curvature are exactly the signature Frangi scores at several scales.",
        invariants: [
            "Eigenvalues are ordered by magnitude, so |λ1| ≤ |λ2|.",
            "Only pixels with λ2 < 0 receive a positive vesselness.",
            "The response map holds the maximum vesselness seen over all scales.",
            "A flat region has both eigenvalues near zero and scores near zero.",
        ],
        correctness:
            "For a bright tubular structure the intensity is concave across the tube, giving a negative eigenvalue of large magnitude, and nearly linear along it, giving a small one. Rb penalizes deviations from a tube and S suppresses low-contrast regions, so their product is large exactly on vessels. The maximum over scales selects the scale matching the local vessel width, and the filter is a classical response rather than an exact segmentation.",
        complexityRationale:
            "Each scale performs a separable Gaussian blur, which costs O(pixels · kernel) because the 2D convolution factors into two 1D passes, then O(pixels) work for derivatives and eigenvalues. The number of scales is fixed, and the response map plus one derivative map per channel use O(pixels) space.",
        uses: [
            "Enhancing blood vessels in retinal and angiographic images",
            "Ridge detection for roads, cracks, and fibers",
            "Preprocessing before vessel segmentation or tracking",
        ],
        references: [
            "Frangi, Niessen, Vincken, and Viergever, Multiscale vessel enhancement filtering, MICCAI, 1998",
            "Lindeberg, Edge detection and ridge detection with automatic scale selection, IJCV, 1998",
            "Sato et al., Three-dimensional multi-scale line filter for segmentation, 1998",
        ],
        workedExample:
            "On a bright diagonal band, the Hessian at a band pixel has a large negative eigenvalue across the band and a small one along it. With β = 0.5 the blobness factor is close to 1, and a strong S makes the structureness factor close to 1 as well, so the vesselness is near 1. A flat background pixel has λ2 ≈ 0 and is rejected, and a corner has λ2 > 0 and is rejected too.",
    },
    id: "frangi-vesselness-filter",
    name: "Frangi Vesselness",
    category: "geometry",
    complexity: { time: "O(scales·pixels·kernel)", space: "O(pixels)" },
    defaultInput: { image: DEFAULT_IMAGE, sigmas: SIGMAS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the grayscale image and the scale list",
        "for each scale, smooth the image with a Gaussian",
        "compute the second derivatives of the smoothed image",
        "for each pixel, build the 2×2 Hessian and order its eigenvalues by magnitude",
        "reject when the larger eigenvalue is not negative; else score Rb, S, and vesselness, keeping the max",
        "return the vesselness map",
    ],
};

export default module;
