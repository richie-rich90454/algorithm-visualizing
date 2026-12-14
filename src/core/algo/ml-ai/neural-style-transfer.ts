/**
 * neural-style-transfer.ts - Neural Style Transfer by Image Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Neural style transfer re-renders a content image in the visual style of a
 * second image. A fixed feature extractor turns each image into activations.
 * Content is preserved by matching the generated activations to the content
 * activations, while style is imposed by matching the Gram matrix, which
 * captures how feature channels co-occur. The generated image is then updated
 * by gradient descent on a weighted sum of the two losses.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T P F^2 H W) for T steps, P pixels, F filters, a H by W image
 *   Space: O(F H W + F^2) for activations and the Gram matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - The generated image is a grid of cells, one per pixel, shaded by value.
 *   - The grid is green where pixels are bright, yellow in the middle.
 *   - meta carries the image, both losses, the weights, and the step index.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

/** Four fixed 3x3 filters: horizontal edge, vertical edge, blur, center. */
const FILTERS: number[][][] = [
    [
        [-1, -1, -1],
        [0, 0, 0],
        [1, 1, 1],
    ],
    [
        [-1, 0, 1],
        [-1, 0, 1],
        [-1, 0, 1],
    ],
    [
        [0.25, 0.5, 0.25],
        [0.5, 1, 0.5],
        [0.25, 0.5, 0.25],
    ],
    [
        [0, 0, 0],
        [0, 1, 0],
        [0, 0, 0],
    ],
];

/** Same-size convolution with zero padding and a ReLU activation. */
function convolve(image: Image, filter: number[][]): Image {
    const height = image.length;
    const width = image[0]?.length ?? 0;
    return Array.from({ length: height }, (_unused, y) =>
        Array.from({ length: width }, (_unusedX, x) => {
            let sum = 0;
            for (let fy = -1; fy <= 1; fy += 1) {
                for (let fx = -1; fx <= 1; fx += 1) {
                    const yy = y + fy;
                    const xx = x + fx;
                    if (yy < 0 || yy >= height || xx < 0 || xx >= width) {
                        continue;
                    }
                    sum += (image[yy]?.[xx] ?? 0) * (filter[fy + 1]?.[fx + 1] ?? 0);
                }
            }
            return Math.max(0, sum);
        }),
    );
}

/** Activations as one feature vector per pixel position. */
function features(image: Image): number[][] {
    const channels = FILTERS.map((filter) => convolve(image, filter));
    const height = image.length;
    const width = image[0]?.length ?? 0;
    const rows: number[][] = [];
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            rows.push(channels.map((channel) => channel[y]?.[x] ?? 0));
        }
    }
    return rows;
}

/** Normalized Gram matrix of the activations. */
function gram(activations: number[][]): number[][] {
    const f = FILTERS.length;
    const matrix = Array.from({ length: f }, () => new Array<number>(f).fill(0));
    for (const row of activations) {
        for (let a = 0; a < f; a += 1) {
            for (let b = 0; b < f; b += 1) {
                matrix[a]![b] = (matrix[a]![b] ?? 0) + (row[a] ?? 0) * (row[b] ?? 0);
            }
        }
    }
    const scale = Math.max(1, activations.length);
    return matrix.map((row) => row.map((value) => value / scale));
}

function contentLoss(activations: number[][], target: number[][]): number {
    let total = 0;
    for (let i = 0; i < activations.length; i += 1) {
        for (let f = 0; f < (activations[i]?.length ?? 0); f += 1) {
            const difference = (activations[i]?.[f] ?? 0) - (target[i]?.[f] ?? 0);
            total += difference * difference;
        }
    }
    return total / Math.max(1, activations.length * FILTERS.length);
}

function styleLoss(activations: number[][], targetGram: number[][]): number {
    const current = gram(activations);
    let total = 0;
    for (let a = 0; a < current.length; a += 1) {
        for (let b = 0; b < current.length; b += 1) {
            const difference = (current[a]?.[b] ?? 0) - (targetGram[a]?.[b] ?? 0);
            total += difference * difference;
        }
    }
    return total;
}

/** Weighted objective for one candidate image. */
function objective(image: Image, content: number[][], style: number[][], contentWeight: number, styleWeight: number): number {
    const activations = features(image);
    return contentWeight * contentLoss(activations, content) + styleWeight * styleLoss(activations, style);
}

function clampImage(image: Image): Image {
    return image.map((row) => row.map((value) => Math.min(1, Math.max(0, value))));
}

/** Cells for every pixel, shaded by value. */
function makeCells(image: Image): VisualEntity[] {
    const cells: VisualEntity[] = [];
    image.forEach((row, y) => {
        row.forEach((value, x) => {
            const state: EntityState = value > 0.66 ? "sorted" : value > 0.33 ? "comparing" : "idle";
            cells.push({
                id: `cell-${y}-${x}`,
                type: "cell",
                label: value.toFixed(2),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: y, col: x, value },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { content?: Image; style?: Image; steps?: number; learningRate?: number; contentWeight?: number; styleWeight?: number } | null) ?? {};
    const validImage = (image: unknown): image is Image =>
        Array.isArray(image) &&
        image.length > 0 &&
        image.every((row) => Array.isArray(row) && row.length > 0 && row.every((value) => Number.isFinite(Number(value))));
    const content: Image = validImage(task.content)
        ? task.content.map((row) => row.map((value) => Math.min(1, Math.max(0, Number(value)))))
        : Array.from({ length: 6 }, (_unused, y) => Array.from({ length: 6 }, (_unusedX, x) => Math.min(1, (x + y) / 10 + 0.1)));
    const style: Image = validImage(task.style)
        ? task.style.map((row) => row.map((value) => Math.min(1, Math.max(0, Number(value)))))
        : Array.from({ length: 6 }, (_unused, y) => Array.from({ length: 6 }, (_unusedX, x) => ((x + y) % 2 === 0 ? 0.9 : 0.1)));
    const steps = Math.max(1, Math.floor(typeof task.steps === "number" ? task.steps : 4));
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.05;
    const contentWeight = typeof task.contentWeight === "number" ? task.contentWeight : 1;
    const styleWeight = typeof task.styleWeight === "number" ? task.styleWeight : 50;

    const contentFeatures = features(content);
    const styleGram = gram(features(style));
    let image: Image = content.map((row) => row.slice());
    let loss = objective(image, contentFeatures, styleGram, contentWeight, styleWeight);

    const snapshot = (step: number, contentValue: number, styleValue: number, total: number) => ({
        step,
        contentLoss: contentValue,
        styleLoss: styleValue,
        totalLoss: total,
        contentWeight,
        styleWeight,
        image: image.map((row) => row.slice()),
        contentImage: content,
        styleImage: style,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(image),
        edges: [],
        description: `Content and style images loaded; ${FILTERS.length} fixed filters define the feature extractor.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: snapshot(0, 0, 0, loss),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(image),
        edges: [],
        description: `Content features extracted: ${contentFeatures.length} positions with ${FILTERS.length} channels each.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: snapshot(0, 0, 0, loss),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(image),
        edges: [],
        description: `Style Gram matrix built: ${styleGram.map((row) => row.map((value) => value.toFixed(2)).join(" ")).join("; ")}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: snapshot(0, 0, 0, loss),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(image),
        edges: [],
        description: `Generated image starts as a copy of the content; total loss ${loss.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: snapshot(0, 0, 0, loss),
    };
    step += 1;

    for (let iteration = 1; iteration <= steps; iteration += 1) {
        const activations = features(image);
        const currentContent = contentLoss(activations, contentFeatures);
        yield {
            stepNumber: step,
            entities: makeCells(image),
            edges: [],
            description: `Step ${iteration} content loss ${currentContent.toFixed(4)}: squared feature difference from the content image.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: snapshot(iteration, currentContent, 0, loss),
        };
        step += 1;

        const currentStyle = styleLoss(activations, styleGram);
        yield {
            stepNumber: step,
            entities: makeCells(image),
            edges: [],
            description: `Step ${iteration} style loss ${currentStyle.toFixed(4)}: squared Gram difference from the style image.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: snapshot(iteration, currentContent, currentStyle, loss),
        };
        step += 1;

        const epsilon = 1e-3;
        const gradient: Image = image.map((row, y) =>
            row.map((_value, x) => {
                const plus = image.map((line) => line.slice());
                plus[y]![x] = (plus[y]?.[x] ?? 0) + epsilon;
                const minus = image.map((line) => line.slice());
                minus[y]![x] = (minus[y]?.[x] ?? 0) - epsilon;
                const up = objective(plus, contentFeatures, styleGram, contentWeight, styleWeight);
                const down = objective(minus, contentFeatures, styleGram, contentWeight, styleWeight);
                return (up - down) / (2 * epsilon);
            }),
        );
        let stepSize = learningRate;
        let candidate = clampImage(image.map((row, y) => row.map((value, x) => value - stepSize * (gradient[y]?.[x] ?? 0))));
        let candidateLoss = objective(candidate, contentFeatures, styleGram, contentWeight, styleWeight);
        let attempts = 0;
        while (candidateLoss > loss && attempts < 8) {
            stepSize /= 2;
            candidate = clampImage(image.map((row, y) => row.map((value, x) => value - stepSize * (gradient[y]?.[x] ?? 0))));
            candidateLoss = objective(candidate, contentFeatures, styleGram, contentWeight, styleWeight);
            attempts += 1;
        }
        if (candidateLoss <= loss) {
            image = candidate;
            loss = candidateLoss;
        }

        yield {
            stepNumber: step,
            entities: makeCells(image),
            edges: [],
            description: `Step ${iteration}: gradient step with backtracking; total loss ${loss.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: snapshot(iteration, currentContent, currentStyle, loss),
        };
        step += 1;
    }

    const finalActivations = features(image);
    const finalContent = contentLoss(finalActivations, contentFeatures);
    const finalStyle = styleLoss(finalActivations, styleGram);
    yield {
        stepNumber: step,
        entities: makeCells(image),
        edges: [],
        description: `Done: content ${finalContent.toFixed(4)}, style ${finalStyle.toFixed(4)}, total ${loss.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...snapshot(steps, finalContent, finalStyle, loss), done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A trained feature extractor already knows what looks like an edge or a texture. Ask it to describe the content image and the style image, then adjust a new image until its features look like the content's features but its channel correlations look like the style's. The Gram matrix is what carries the style, because it records which features appear together regardless of where.",
        invariants: [
            "The feature extractor is fixed, so only the generated image changes.",
            "Each gradient step with backtracking never increases the weighted objective.",
            "The Gram matrix is symmetric and positive semidefinite.",
        ],
        correctness:
            "The content term is a squared Euclidean distance between activation maps, so its minimum is zero when the generated features equal the content features. The style term is a squared distance between Gram matrices, whose diagonal holds each channel's energy and whose off-diagonal holds pairwise co-activation, which is invariant to spatial rearrangement. A central-difference gradient of their weighted sum followed by a backtracking line search yields a descent direction and a step that does not increase the objective, so the iteration converges to a local minimum.",
        complexityRationale:
            "A forward pass convolves H by W pixels with 3x3 filters for F channels, costing O(F H W). The finite-difference gradient evaluates the objective twice per pixel, so one step costs O(P F H W) with P pixels, and the Gram matrix adds O(P F^2). Storing activations and the F by F Gram matrix uses O(F H W + F^2) space.",
        uses: [
            "Artistic image stylization and photo filtering",
            "Texture synthesis and data augmentation",
            "A concrete example of optimizing an image through a frozen network",
        ],
        references: [
            "Gatys, Ecker, and Bethge, A Neural Algorithm of Artistic Style, 2015",
            "Jing et al., Neural Style Transfer: A Review, IEEE Transactions on Visualization and Computer Graphics, 2020",
        ],
        workedExample:
            "Starting from a smooth diagonal ramp content and a checkerboard style, the first step measures a moderate content loss and a large style loss. The Gram target has strong alternating channel energy, so the gradient pushes pixels toward the checkerboard pattern while the content term resists, and after a few backtracked steps the total loss has fallen noticeably.",
    },
    id: "neural-style-transfer",
    name: "Neural Style Transfer",
    category: "ml-ai",
    complexity: { time: "O(T P F^2 H W)", space: "O(F H W + F^2)" },
    defaultInput: {
        content: [
            [0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
            [0.2, 0.3, 0.4, 0.5, 0.6, 0.7],
            [0.3, 0.4, 0.5, 0.6, 0.7, 0.8],
            [0.4, 0.5, 0.6, 0.7, 0.8, 0.9],
            [0.5, 0.6, 0.7, 0.8, 0.9, 1.0],
            [0.6, 0.7, 0.8, 0.9, 1.0, 1.0],
        ],
        style: [
            [0.9, 0.1, 0.9, 0.1, 0.9, 0.1],
            [0.1, 0.9, 0.1, 0.9, 0.1, 0.9],
            [0.9, 0.1, 0.9, 0.1, 0.9, 0.1],
            [0.1, 0.9, 0.1, 0.9, 0.1, 0.9],
            [0.9, 0.1, 0.9, 0.1, 0.9, 0.1],
            [0.1, 0.9, 0.1, 0.9, 0.1, 0.9],
        ],
        steps: 4,
        learningRate: 0.05,
        contentWeight: 1,
        styleWeight: 50,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the content image, the style image, and a fixed feature extractor",
        "compute content features at the chosen layer",
        "compute the style Gram matrix at each style layer",
        "initialize the generated image from the content",
        "measure content loss as the squared feature difference",
        "measure style loss as the squared Gram difference",
        "take a gradient step on the generated image",
        "done: report the final losses and the generated image",
    ],
};

export default module;
