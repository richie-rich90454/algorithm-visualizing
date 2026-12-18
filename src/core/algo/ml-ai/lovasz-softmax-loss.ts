/**
 * lovasz-softmax-loss.ts - Lovász-Softmax Loss for Binary Segmentation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Jaccard index (IoU) is the natural score for segmentation, but it is a
 * set function and cannot be optimized by gradient descent directly. The
 * Lovász extension turns any submodular set function into a convex piecewise
 * linear function of the per-pixel errors, and the chain rule then yields a
 * usable gradient. This demo trains binary logits with that surrogate loss.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n log n) for n pixels
 *   Space: O(n) for the errors, order, and gradients
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each pixel is a bar whose height is its predicted probability.
 *   - Positive pixels are green; negatives are gray; the sorted prefix is
 *     reported in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Numerically stable sigmoid. */
function sigmoid(z: number): number {
    if (z >= 0) {
        return 1 / (1 + Math.exp(-z));
    }
    const e = Math.exp(z);
    return e / (1 + e);
}

/** Per-pixel error: 1 - p for positives and p for negatives. */
function pixelErrors(probs: number[], labels: number[]): number[] {
    return probs.map((p, i) => (labels[i] === 1 ? 1 - p : p));
}

/** Indices sorted by decreasing error. */
function sortByError(errors: number[]): number[] {
    return errors
        .map((error, index) => ({ error, index }))
        .sort((a, b) => b.error - a.error || a.index - b.index)
        .map((entry) => entry.index);
}

/** Jaccard loss of the set of the first k sorted pixels. */
function prefixLosses(order: number[], labels: number[]): number[] {
    const totalPositive = labels.filter((label) => label === 1).length;
    const losses: number[] = [];
    let intersection = 0;
    for (let k = 1; k <= order.length; k += 1) {
        if (labels[order[k - 1] ?? 0] === 1) {
            intersection += 1;
        }
        const union = k + totalPositive - intersection;
        losses.push(union === 0 ? 0 : 1 - intersection / union);
    }
    return losses;
}

/** Lovász extension from the sorted errors and prefix losses. */
function lovaszValue(errors: number[], order: number[], losses: number[]): number {
    let value = 0;
    for (let k = 0; k < order.length; k += 1) {
        const current = errors[order[k] ?? 0] ?? 0;
        const next = k + 1 < order.length ? (errors[order[k + 1] ?? 0] ?? 0) : 0;
        value += (losses[k] ?? 0) * (current - next);
    }
    return value;
}

/** Gradient of the Lovász extension with respect to each error. */
function errorGradient(order: number[], losses: number[]): number[] {
    const gradient = new Array<number>(order.length).fill(0);
    for (let k = 0; k < order.length; k += 1) {
        const previous = k === 0 ? 0 : (losses[k - 1] ?? 0);
        gradient[order[k] ?? 0] = (losses[k] ?? 0) - previous;
    }
    return gradient;
}

/** Build one bar per pixel. */
function makeBars(
    probs: number[],
    labels: number[],
    gradients: number[],
    active: number,
): VisualEntity[] {
    return probs.map((p, index) => ({
        id: `pixel-${index}`,
        type: "bar" as const,
        label: `${labels[index] === 1 ? "+" : "-"}${p.toFixed(3)}`,
        value: p,
        state: (index === active
            ? "highlight"
            : labels[index] === 1
              ? "sorted"
              : "idle") as EntityState,
        x: index,
        y: p,
        width: 1,
        height: p,
        metadata: { index, p, label: labels[index] ?? 0, gradient: gradients[index] ?? 0 },
    }));
}

/** The Lovász-Softmax training generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            logits?: number[];
            labels?: number[];
            iterations?: number;
            learningRate?: number;
        } | null) ?? {};
    const logits = Array.isArray(task.logits)
        ? [...task.logits]
        : [0.5, -0.2, 0.1, 0.8, -0.52, 0.3];
    const labels = Array.isArray(task.labels) ? [...task.labels] : [1, 1, 0, 0, 0, 1];
    const iterations =
        typeof task.iterations === "number" ? Math.max(1, Math.floor(task.iterations)) : 3;
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.5;
    const n = Math.min(logits.length, labels.length);
    labels.length = n;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(logits.map(sigmoid), labels, new Array<number>(n).fill(0), -1),
        edges: [],
        description: `Start with ${n} pixels and ${labels.filter((l) => l === 1).length} positives.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { iteration: 0, logits: logits.slice(0, n) },
    };
    step += 1;

    let currentLoss = 0;
    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const probs = logits.slice(0, n).map(sigmoid);
        yield {
            stepNumber: step,
            entities: makeBars(probs, labels, new Array<number>(n).fill(0), -1),
            edges: [],
            description: `Iteration ${iteration}: converted logits to probabilities.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { iteration, probs },
        };
        step += 1;

        const errors = pixelErrors(probs, labels);
        yield {
            stepNumber: step,
            entities: makeBars(probs, labels, new Array<number>(n).fill(0), -1),
            edges: [],
            description: `Per-pixel errors: ${errors.map((e) => e.toFixed(3)).join(", ")}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { iteration, errors },
        };
        step += 1;

        const order = sortByError(errors);
        yield {
            stepNumber: step,
            entities: makeBars(probs, labels, new Array<number>(n).fill(0), order[0] ?? -1),
            edges: [],
            description: `Sorted pixel order by decreasing error: ${order.join(", ")}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { iteration, order },
        };
        step += 1;

        const losses = prefixLosses(order, labels);
        yield {
            stepNumber: step,
            entities: makeBars(probs, labels, new Array<number>(n).fill(0), -1),
            edges: [],
            description: `Prefix Jaccard losses: ${losses.map((l) => l.toFixed(3)).join(", ")}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { iteration, losses },
        };
        step += 1;

        currentLoss = lovaszValue(errors, order, losses);
        yield {
            stepNumber: step,
            entities: makeBars(probs, labels, new Array<number>(n).fill(0), -1),
            edges: [],
            description: `Lovász extension value ${currentLoss.toFixed(5)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { iteration, loss: currentLoss },
        };
        step += 1;

        const eGrad = errorGradient(order, losses);
        const gradients = probs.map((p, i) => {
            const dEdz = labels[i] === 1 ? -p * (1 - p) : p * (1 - p);
            return (eGrad[i] ?? 0) * dEdz;
        });
        yield {
            stepNumber: step,
            entities: makeBars(probs, labels, gradients, -1),
            edges: [],
            description: `Backpropagated gradients: ${gradients.map((g) => g.toFixed(4)).join(", ")}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { iteration, gradients },
        };
        step += 1;

        for (let i = 0; i < n; i += 1) {
            logits[i] = (logits[i] ?? 0) - learningRate * (gradients[i] ?? 0);
        }
        yield {
            stepNumber: step,
            entities: makeBars(logits.slice(0, n).map(sigmoid), labels, gradients, -1),
            edges: [],
            description: `Gradient step on the logits with rate ${learningRate}.`,
            codeLineNumber: 7,
            layout: "array",
            meta: { iteration, logits: logits.slice(0, n) },
        };
        step += 1;
    }

    const finalProbs = logits.slice(0, n).map(sigmoid);
    yield {
        stepNumber: step,
        entities: makeBars(finalProbs, labels, new Array<number>(n).fill(0), -1),
        edges: [],
        description: `Done: final Lovász loss ${currentLoss.toFixed(5)} and probabilities ${finalProbs.map((p) => p.toFixed(3)).join(", ")}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { iteration: iterations, loss: currentLoss, probs: finalProbs },
    };
}

/** The Lovász-Softmax loss module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "IoU counts how much of the union is correctly covered, which is a set function: adding a pixel can change the score in a way that depends on what is already selected. The Lovász extension handles this by sorting pixels by error and blending the Jaccard losses of the top-k sets. The blend is linear in the errors, so its slope gives a gradient for every pixel.",
        invariants: [
            "Errors are sorted in decreasing order before the extension is formed.",
            "The prefix loss at k uses exactly the top-k pixels by error.",
            "When all errors are equal the extension reduces to the plain Jaccard loss.",
        ],
        correctness:
            "The Jaccard loss is submodular in the set of predicted positives. The Lovász extension of a submodular function equals the convex combination of its values on the sorted level sets, and it is convex and differentiable almost everywhere. Its gradient is the difference of consecutive prefix losses assigned to the sorted coordinates, so descending it minimizes a tight convex surrogate of the non-differentiable IoU loss.",
        complexityRationale:
            "Each iteration sorts n pixels, which costs O(n log n), and touches each pixel a constant number of times for the prefix losses and gradients. Storing the errors, order, and gradient arrays costs O(n) space.",
        uses: [
            "Medical image segmentation where foreground regions are small",
            "Road and building extraction from satellite imagery",
            "Any dense prediction task scored by intersection over union",
        ],
        references: [
            "Berman, Triki, and Blaschko, The Lovász-Softmax Loss: A Tractable Surrogate for the Optimization of the Intersection-Over-Union Measure in Neural Networks, CVPR 2018",
            "Lovász, Submodular Functions and Convexity, in Mathematical Programming: The State of the Art, 1983",
        ],
        workedExample:
            "With probabilities 0.8 and 0.4 for one positive and one negative pixel, the errors are 0.2 and 0.4. The negative pixel ranks first, and its prefix has Jaccard loss 1 because no true positive has been included yet. The second prefix includes the positive pixel, giving IoU one half and loss one half. The extension blends both values by their error gaps.",
    },
    id: "lovasz-softmax-loss",
    name: "Lovász-Softmax Loss",
    category: "ml-ai",
    complexity: { time: "O(iterations * n log n)", space: "O(n)" },
    defaultInput: {
        logits: [0.5, -0.2, 0.1, 0.8, -0.52, 0.3],
        labels: [1, 1, 0, 0, 0, 1],
        iterations: 3,
        learningRate: 0.5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize logits z and binary labels y",
        "convert logits to probabilities with the sigmoid",
        "form per-pixel errors: 1 - p for positives, p for negatives",
        "sort pixels by decreasing error",
        "for each prefix compute the Jaccard loss of the top-k set",
        "combine the prefix losses into the Lovász extension value",
        "build the gradient from prefix differences and backpropagate through the sigmoid",
        "update the logits by gradient descent",
        "done: report the final loss and probabilities",
    ],
};

export default module;
