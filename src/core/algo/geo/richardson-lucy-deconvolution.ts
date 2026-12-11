/**
 * richardson-lucy-deconvolution.ts – Iterative image deconvolution.
 * Alternates a blur of the estimate, a ratio against the observation, and a
 * correlation of that ratio with the flipped point-spread function, which
 * multiplies the estimate toward the sharp image. Time O(iterations*rows*cols*
 * psfArea), Space O(rows*cols).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}

function gaussianPsf(): number[][] {
    return [
        [1, 2, 1],
        [2, 4, 2],
        [1, 2, 1],
    ].map((row) => row.map((value) => value / 16));
}

function truthImage(): number[][] {
    return Array.from({ length: 7 }, (_, r) =>
        Array.from({ length: 7 }, (_, c) => (r >= 2 && r <= 4 && c >= 2 && c <= 4 ? 200 : 20)),
    );
}

function filter2d(
    input: number[][],
    kernel: number[][],
    flip: boolean,
    rows: number,
    cols: number,
): number[][] {
    const size = kernel.length;
    const half = Math.floor(size / 2);
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            let sum = 0;
            for (let dr = -half; dr <= half; dr += 1) {
                for (let dc = -half; dc <= half; dc += 1) {
                    const k = flip
                        ? (kernel[half - dr]?.[half - dc] ?? 0)
                        : (kernel[half + dr]?.[half + dc] ?? 0);
                    const rr = clamp(r + dr, 0, rows - 1);
                    const cc = clamp(c + dc, 0, cols - 1);
                    sum += k * (input[rr]?.[cc] ?? 0);
                }
            }
            return sum;
        }),
    );
}

function defaultObserved(): number[][] {
    const truth = truthImage();
    const psf = gaussianPsf();
    return filter2d(truth, psf, true, truth.length, truth[0]?.length ?? 0);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { image?: number[][]; psf?: number[][]; iterations?: number } | null) ?? {};
    const observed = task.image ?? defaultObserved();
    const psf = task.psf ?? gaussianPsf();
    const iterations = clamp(Math.floor(task.iterations ?? 6), 1, 10);
    const rows = observed.length;
    const cols = observed[0]?.length ?? 0;
    let estimate = observed.map((row) => row.slice());
    let previous = estimate.map((row) => row.slice());
    let step = 0;
    const eps = 1e-6;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const value = estimate[r]?.[c] ?? 0;
                const changed = Math.abs(value - (previous[r]?.[c] ?? 0)) > 0.5;
                const state: EntityState = final ? "sorted" : changed ? "comparing" : "unvisited";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: String(Math.round(value)),
                    value: Math.round(value),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, value: Number(value.toFixed(6)) },
                });
            }
        }
        const flat = estimate.flat();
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
                iterations,
                maxValue: Number(Math.max(...flat).toFixed(4)),
                sum: Number(flat.reduce((a, b) => a + b, 0).toFixed(4)),
                ...meta,
            },
        };
    };

    yield snapshot(`Start the estimate as a copy of the observed image.`, 0);

    for (let iter = 0; iter < iterations; iter += 1) {
        yield snapshot(`Iteration ${iter + 1} of ${iterations}.`, 1, { iteration: iter });

        const blurred = filter2d(estimate, psf, true, rows, cols);
        yield snapshot(`Blur the estimate with the point-spread function.`, 2, {
            iteration: iter,
            blurredSum: Number(
                blurred.flat().reduce((a, b) => a + b, 0).toFixed(4),
            ),
        });

        const ratio = Array.from({ length: rows }, (_, r) =>
            Array.from({ length: cols }, (_, c) => {
                const value = blurred[r]?.[c] ?? 0;
                return (observed[r]?.[c] ?? 0) / Math.max(value, eps);
            }),
        );
        yield snapshot(`Form the ratio observed / blurred estimate.`, 3, {
            iteration: iter,
            maxRatio: Number(Math.max(...ratio.flat()).toFixed(4)),
        });

        const correction = filter2d(ratio, psf, false, rows, cols);
        yield snapshot(`Correlate the ratio with the flipped point-spread function.`, 4, {
            iteration: iter,
            maxCorrection: Number(Math.max(...correction.flat()).toFixed(4)),
        });

        previous = estimate.map((row) => row.slice());
        estimate = estimate.map((row, r) =>
            row.map((value, c) => Math.max(0, value * (correction[r]?.[c] ?? 1))),
        );
        yield snapshot(`Multiply the estimate by the correction.`, 5, { iteration: iter });
    }

    yield snapshot(`Deconvolution complete: the estimate approximates the sharp image.`, 6, {}, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If the sharp image were known, blurring it with the point-spread function would reproduce the observation. Richardson-Lucy turns that around: start from the observation, blur the current guess, compare it with the observation as a ratio, and push the guess in the direction that would fix the mismatch. Repeating the correction sharpens the estimate while keeping every value non-negative.",
        invariants: [
            "The estimate is always non-negative because it starts non-negative and is multiplied by positive corrections.",
            "A perfect estimate gives a ratio of one everywhere, so the correction is one and the estimate stops changing.",
            "Each iteration preserves the total intensity when the point-spread function is normalized and the borders are handled exactly.",
        ],
        correctness:
            "The update is the multiplicative form of an expectation-maximization step for Poisson-distributed observations. The ratio measures how much more intensity the observation needs at each location, and correlating it back through the point-spread function spreads that demand to the pixels that could have contributed. A fixed point has blurred estimate equal to the observation, and because the update is a positive multiplicative map the estimate cannot become negative. With a delta point-spread function the blur is the identity, the ratio is one, and the estimate is unchanged.",
        complexityRationale:
            "Each iteration performs two separable convolutions over the image with a point-spread function of area psfArea, so time is O(iterations*rows*cols*psfArea). The estimate, the previous estimate, and the temporary blurred and ratio images are all one image each, giving O(rows*cols) space.",
        uses: [
            "Sharpening microscopy and astronomy images blurred by the optics",
            "Restoring photographs degraded by motion or defocus blur",
            "Emission tomography reconstruction",
        ],
        references: [
            "Richardson, Bayesian-Based Iterative Method of Image Restoration, JOSA (1972)",
            "Lucy, An Iterative Technique for the Rectification of Observed Distributions, Astronomical Journal (1974)",
            "Biggs and Andrews, Acceleration of Iterative Image Restoration Algorithms, Applied Optics (1997)",
        ],
        workedExample:
            "A single bright pixel of 160 blurred to values 10, 20, 10 in a row with a normalized [1,2,1]/4 kernel: the first blur of the observation gives a wider profile, the ratio is above one near the peak, and correlating it back multiplies the peak by roughly 2.4 while suppressing the tails. After a few iterations the profile tightens toward the original spike.",
    },
    id: "richardson-lucy-deconvolution",
    name: "Richardson-Lucy Deconvolution",
    category: "geometry",
    complexity: { time: "O(iterations * rows * cols * psfArea)", space: "O(rows * cols)" },
    defaultInput: { image: defaultObserved(), psf: gaussianPsf(), iterations: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "start the estimate as a copy of the observed image",
        "for each iteration",
        "blur the estimate with the point-spread function",
        "form the ratio observed divided by the blurred estimate",
        "correlate the ratio with the flipped point-spread function",
        "multiply the estimate by the correction",
        "done: the estimate approximates the sharp image",
    ],
};

export default module;
