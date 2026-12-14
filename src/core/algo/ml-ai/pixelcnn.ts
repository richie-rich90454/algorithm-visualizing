/**
 * pixelcnn.ts - PixelCNN Masked Autoregressive Convolution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * PixelCNN models a whole image as a product of per-pixel Bernoulli
 * probabilities, each conditioned only on pixels that come earlier in raster
 * order. A single masked convolution enforces that ordering: the 3x3 filter
 * may see the row above and the pixels to the left in the current row, but the
 * center pixel and everything after it are masked to zero. Because every
 * conditional is normalized, multiplying them gives a normalized joint
 * distribution over all binary images, and sampling proceeds one pixel at a
 * time, feeding each generated value back into the mask.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(height * width * kernel^2) per image
 *   Space: O(height * width + kernel^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells are the image pixels; the current pixel is yellow, earlier pixels
 *     green, and future pixels gray.
 *   - The first frame draws the causal mask itself, one cell per filter tap.
 *   - meta carries the weights, mask, conditionals, and joint likelihood so
 *     the factorization can be verified independently.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Numerically stable logistic function. */
function sigmoid(z: number): number {
    if (z >= 0) {
        const e = Math.exp(-z);
        return 1 / (1 + e);
    }
    const e = Math.exp(z);
    return e / (1 + e);
}

/** Type-A mask: a tap is visible only if it lies strictly earlier in raster order. */
function causalMask(): Matrix {
    return [
        [1, 1, 1],
        [1, 0, 0],
        [0, 0, 0],
    ];
}

/** The masked convolution logit at one pixel. */
function logitAt(
    image: Matrix,
    row: number,
    col: number,
    weights: Matrix,
    mask: Matrix,
    bias: number,
): number {
    let sum = bias;
    const height = image.length;
    const width = image[0]?.length ?? 0;
    for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
            const rr = row + dr;
            const cc = col + dc;
            if (rr < 0 || rr >= height || cc < 0 || cc >= width) {
                continue;
            }
            const allowed = mask[dr + 1]?.[dc + 1] ?? 0;
            if (!allowed) {
                continue;
            }
            sum += (weights[dr + 1]?.[dc + 1] ?? 0) * (image[rr]?.[cc] ?? 0);
        }
    }
    return sum;
}

/** Draw the image grid with the current pixel highlighted. */
function imageEntities(image: Matrix, current: number, probabilities: number[]): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const width = image[0]?.length ?? 0;
    for (let row = 0; row < image.length; row += 1) {
        for (let col = 0; col < width; col += 1) {
            const index = row * width + col;
            let state: EntityState = "unvisited";
            if (index < current) {
                state = "sorted";
            } else if (index === current) {
                state = "comparing";
            }
            const probability = probabilities[index];
            entities.push({
                id: `pixel-${row}-${col}`,
                type: "cell",
                label: probability === undefined ? String(image[row]?.[col] ?? 0) : (probability ?? 0).toFixed(2),
                value: image[row]?.[col] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    index,
                    value: image[row]?.[col] ?? 0,
                    probability: probability ?? -1,
                },
            });
        }
    }
    return entities;
}

/** Draw the causal mask as a grid of cells. */
function maskEntities(mask: Matrix): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < mask.length; row += 1) {
        for (let col = 0; col < (mask[row]?.length ?? 0); col += 1) {
            const allowed = mask[row]?.[col] ?? 0;
            entities.push({
                id: `tap-${row}-${col}`,
                type: "cell",
                label: String(allowed),
                value: allowed,
                state: allowed ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, dr: row - 1, dc: col - 1, allowed: allowed === 1 },
            });
        }
    }
    return entities;
}

/** The PixelCNN generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Matrix; seed?: number; bias?: number } | null) ?? {};
    const image: Matrix = task.image ?? [
        [1, 0, 1],
        [0, 1, 0],
        [1, 1, 0],
    ];
    const height = image.length;
    const width = image[0]?.length ?? 0;
    const seed = Math.floor(Number(task.seed ?? 11)) || 11;
    const bias = Number.isFinite(Number(task.bias)) ? Number(task.bias) : 0;
    const rng = makeRng(seed);
    const weights: Matrix = [0, 1, 2].map(() => [0, 1, 2].map(() => (rng() * 2 - 1) * 0.9));
    const mask = causalMask();

    let step = 0;
    yield {
        stepNumber: step,
        entities: maskEntities(mask),
        edges: [],
        description: `Built a 3x3 causal mask from seed ${seed}: the center and all later taps are hidden.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            image: image.map((row) => row.slice()),
            weights: weights.map((row) => row.slice()),
            mask: mask.map((row) => row.slice()),
            bias,
            height,
            width,
            conditionals: [],
            joint: 0,
            logJoint: 0,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: imageEntities(image, -1, []),
        edges: [],
        description: `Walk the ${height * width} pixels in raster order, one conditional at a time.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { height, width, current: -1 },
    };
    step += 1;

    const conditionals: number[] = [];
    let logJoint = 0;
    for (let index = 0; index < height * width; index += 1) {
        const row = Math.floor(index / width);
        const col = index % width;
        const observed = image[row]?.[col] ?? 0;

        yield {
            stepNumber: step,
            entities: imageEntities(image, index, conditionals),
            edges: [],
            description: `Pixel (${row}, ${col}) sees only earlier pixels inside the masked window.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                current: index,
                row,
                col,
                neighborhood: [row - 1, row, row + 1].flatMap((rr) =>
                    [col - 1, col, col + 1]
                        .map((cc) => ({ row: rr, col: cc, allowed: (mask[rr - row + 1]?.[cc - col + 1] ?? 0) === 1 }))
                        .filter((entry) => entry.allowed && entry.row >= 0 && entry.row < height && entry.col >= 0 && entry.col < width),
                ),
            },
        };
        step += 1;

        const logit = logitAt(image, row, col, weights, mask, bias);
        const probability = sigmoid(logit);
        conditionals.push(probability);
        yield {
            stepNumber: step,
            entities: imageEntities(image, index, conditionals),
            edges: [],
            description: `Convolution logit ${logit.toFixed(4)} gives p(x=1) = ${probability.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { current: index, row, col, logit, probability, observed },
        };
        step += 1;

        const contribution = observed === 1 ? probability : 1 - probability;
        logJoint += Math.log(Math.max(1e-12, contribution));
        yield {
            stepNumber: step,
            entities: imageEntities(image, index, conditionals),
            edges: [],
            description: `Observed ${observed}, so multiply by ${contribution.toFixed(4)}; running log-likelihood ${logJoint.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { current: index, contribution, logJoint, joint: Math.exp(logJoint) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: imageEntities(image, height * width, conditionals),
        edges: [],
        description: `The nine conditionals multiply to a joint likelihood of ${Math.exp(logJoint).toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { joint: Math.exp(logJoint), logJoint, conditionals: conditionals.slice() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: imageEntities(image, height * width, conditionals),
        edges: [],
        description: `Done: joint log-likelihood ${logJoint.toFixed(6)} for this ${height}x${width} image.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            joint: Math.exp(logJoint),
            logJoint,
            conditionals: conditionals.slice(),
            weights: weights.map((row) => row.slice()),
            mask: mask.map((row) => row.slice()),
            bias,
        },
    };
}

/** The PixelCNN module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Writing the probability of an image as a chain of per-pixel guesses turns an intractable high-dimensional problem into many small ones. Each guess may look only at pixels already revealed, which is exactly what a triangular mask on a convolution enforces. Once every conditional is a simple sigmoid, the product is a valid probability distribution and images can be scored or generated left to right, top to bottom.",
        invariants: [
            "The mask never lets a pixel see itself or a later pixel in raster order.",
            "Every conditional is a Bernoulli probability between zero and one.",
            "The joint likelihood is the product of the conditionals for the observed pixels.",
            "Changing a later pixel cannot change an earlier conditional.",
        ],
        correctness:
            "For any fixed ordering, the chain rule writes the joint as the product of each pixel given its predecessors. The masked convolution computes each conditional using only predecessors, so the factorization is exact and the product over all binary images sums to one by induction on the number of pixels. The module computes the same product in log space to avoid underflow.",
        complexityRationale:
            "Each of the H times W pixels evaluates a 3x3 masked window, so a full pass costs O(H W k^2) with k = 3, and storing the image plus the filter is O(H W + k^2).",
        uses: [
            "Density estimation and generation for images and audio",
            "Autoregressive priors inside larger generative pipelines",
            "Teaching masked convolutions and the chain rule of probability",
        ],
        references: [
            "van den Oord, Kalchbrenner, and Kavukcuoglu, Pixel Recurrent Neural Networks, 2016",
            "van den Oord et al., Conditional Image Generation with PixelCNN Decoders, 2016",
        ],
        workedExample:
            "On a 3x3 image the top-left pixel has no visible neighbors, so its conditional is the sigmoid of the bias alone. The center pixel can see the top row and the pixel to its left, and the bottom-right pixel can see all eight earlier pixels. Multiplying the nine conditionals gives the likelihood of that particular image.",
    },
    id: "pixelcnn",
    name: "PixelCNN (Masked Autoregressive Convolution)",
    category: "ml-ai",
    complexity: { time: "O(height * width * kernel^2)", space: "O(height * width + kernel^2)" },
    defaultInput: {
        image: [
            [1, 0, 1],
            [0, 1, 0],
            [1, 1, 0],
        ],
        seed: 11,
        bias: 0,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the image size, seed the filter weights, and build the causal mask",
        "for each pixel in raster order",
        "gather the already-known pixels inside its masked neighborhood",
        "compute the convolution logit and its sigmoid probability",
        "multiply the joint likelihood by p(observed) or 1 - p(observed)",
        "after the last pixel the product is the image likelihood",
        "done: report the joint log-likelihood",
    ],
};

export default module;
