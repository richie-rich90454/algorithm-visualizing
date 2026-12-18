/**
 * binaryconnect.ts - BinaryConnect Binarized Weight Training
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * BinaryConnect trains a neural network while restricting the weights used in
 * the forward and backward passes to plus or minus one. A full-precision copy
 * of each weight is kept as a shadow value; it accumulates ordinary gradient
 * descent updates and is clipped to the interval [-1, 1]. At every step the
 * shadow weights are binarized again, so predictions use only two values while
 * the learning signal still lives in continuous space. This module trains a
 * small linear predictor on a tiny regression set and shows each stage.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * n * d) for n examples and d weights
 *   Space: O(d) for the shadow weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per weight, showing the current value.
 *   - Positive binary weights are active, negative ones are comparing.
 *   - Meta carries the shadow weights, the binary weights, and the loss.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Binarize a shadow weight; zero maps to plus one. */
function binarize(w: number[]): number[] {
    return w.map((value) => (value >= 0 ? 1 : -1));
}

/** Linear predictions under the binary weights. */
function predict(x: number[][], wb: number[]): number[] {
    return x.map((row) => row.reduce((sum, xv, j) => sum + xv * (wb[j] ?? 0), 0));
}

/** Mean squared error divided by two. */
function squaredLoss(pred: number[], y: number[]): number {
    let total = 0;
    for (let i = 0; i < pred.length; i += 1) {
        const d = (pred[i] ?? 0) - (y[i] ?? 0);
        total += d * d;
    }
    return total / (2 * Math.max(1, pred.length));
}

/** Gradient of the loss with respect to the binary weights. */
function gradient(x: number[][], pred: number[], y: number[], dim: number): number[] {
    const g = new Array<number>(dim).fill(0);
    const n = Math.max(1, x.length);
    for (let i = 0; i < x.length; i += 1) {
        const d = (pred[i] ?? 0) - (y[i] ?? 0);
        for (let j = 0; j < dim; j += 1) {
            g[j] = (g[j] ?? 0) + (d * (x[i]?.[j] ?? 0)) / n;
        }
    }
    return g;
}

function clamp(value: number, limit: number): number {
    return Math.max(-limit, Math.min(limit, value));
}

/** One bar per weight, labeled with its current value. */
function makeBars(values: number[], binary: number[], highlight: boolean): VisualEntity[] {
    return values.map((value, index) => {
        const bit = binary[index] ?? 0;
        const state: EntityState = highlight ? "highlight" : bit >= 0 ? "active" : "comparing";
        return {
            id: `weight-${index}`,
            type: "bar" as const,
            label: `${value.toFixed(3)} (${bit >= 0 ? "+1" : "-1"})`,
            value,
            state,
            x: index,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, shadow: value, binary: bit },
        };
    });
}

/** The BinaryConnect training generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            w0?: number[];
            x?: number[][];
            y?: number[];
            lr?: number;
            epochs?: number;
            clip?: number;
        } | null) ?? {};
    const w = (task.w0 ?? [0.2, -0.3]).slice();
    const x = task.x ?? [
        [1, 0],
        [0, 1],
        [1, 1],
        [2, 1],
        [1, 2],
        [2, 2],
    ];
    const y = task.y ?? [2, 1, 2, 4, 3, 4];
    const lr = typeof task.lr === "number" ? task.lr : 0.5;
    const rawEpochs = Math.floor(typeof task.epochs === "number" ? task.epochs : 6);
    const epochs = Math.min(1000, Math.max(1, Number.isFinite(rawEpochs) ? rawEpochs : 6));
    const clip = typeof task.clip === "number" ? Math.abs(task.clip) : 1;
    const dim = w.length;

    let step = 0;
    let wb = binarize(w);
    yield {
        stepNumber: step,
        entities: makeBars(w, wb, false),
        edges: [],
        description: `BinaryConnect on ${x.length} examples with ${dim} weights, learning rate ${lr}, clip ${clip}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { epoch: 0, weights: [...w], binary: [...wb], loss: 0 },
    };
    step += 1;

    let loss = 0;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
        wb = binarize(w);
        yield {
            stepNumber: step,
            entities: makeBars(w, wb, false),
            edges: [],
            description: `Epoch ${epoch + 1}: binarize the shadow weights to ${wb.join(", ")}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { epoch: epoch + 1, weights: [...w], binary: [...wb], loss },
        };
        step += 1;

        const pred = predict(x, wb);
        loss = squaredLoss(pred, y);
        yield {
            stepNumber: step,
            entities: makeBars(w, wb, false),
            edges: [],
            description: `Forward pass with the binary weights gives loss ${loss.toFixed(6)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                epoch: epoch + 1,
                weights: [...w],
                binary: [...wb],
                loss,
                predictions: [...pred],
            },
        };
        step += 1;

        const g = gradient(x, pred, y, dim);
        yield {
            stepNumber: step,
            entities: makeBars(w, wb, false),
            edges: [],
            description: `Gradient of the loss: ${g.map((v) => v.toFixed(4)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { epoch: epoch + 1, weights: [...w], binary: [...wb], loss, gradient: [...g] },
        };
        step += 1;

        for (let j = 0; j < dim; j += 1) {
            w[j] = (w[j] ?? 0) - lr * (g[j] ?? 0);
        }
        yield {
            stepNumber: step,
            entities: makeBars(w, wb, false),
            edges: [],
            description: `Shadow update w = w - lr * g before clipping: ${w.map((v) => v.toFixed(4)).join(", ")}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { epoch: epoch + 1, weights: [...w], binary: [...wb], loss, gradient: [...g] },
        };
        step += 1;

        for (let j = 0; j < dim; j += 1) {
            w[j] = clamp(w[j] ?? 0, clip);
        }
        yield {
            stepNumber: step,
            entities: makeBars(w, wb, false),
            edges: [],
            description: `Clip the shadow weights to [-${clip}, ${clip}]: ${w.map((v) => v.toFixed(4)).join(", ")}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { epoch: epoch + 1, weights: [...w], binary: [...wb], loss },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(w, wb, false),
            edges: [],
            description: `End of epoch ${epoch + 1}: recorded loss ${loss.toFixed(6)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { epoch: epoch + 1, weights: [...w], binary: [...wb], loss },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(w, binarize(w), true),
        edges: [],
        description: `Finished: binary weights ${binarize(w).join(", ")}, final loss ${loss.toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            epoch: epochs,
            weights: [...w],
            binary: [...binarize(w)],
            loss,
            done: true,
        },
    };
}

/** The BinaryConnect module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A network whose weights are only plus or minus one needs almost no memory or multiplication, since a weight times an input is just the input with its sign. BinaryConnect reaches such weights by training a hidden full-precision copy: the forward pass uses the signs, the backward pass sends gradients to the shadow values, and ordinary gradient descent moves them. Clipping keeps the shadow values near the two signs they must eventually become.",
        invariants: [
            "Every prediction uses binary weights that are exactly the signs of the shadow weights.",
            "The shadow weights always stay inside the clipping interval [-1, 1] after each update.",
            "The gradient is evaluated at the binary weights, not at the shadow weights.",
        ],
        correctness:
            "The forward pass is an ordinary linear model with weights restricted to the two signs, so its loss is well defined. The straight-through idea treats the sign function as if its derivative were the identity almost everywhere, so the gradient with respect to the binary weights is also a valid descent direction for the shadow weights. Each shadow step decreases the loss to first order, and clipping only projects the iterate back into a convex box, which cannot increase the distance to a minimizer inside the box. The shadow values therefore drift toward signs that fit the data.",
        complexityRationale:
            "Each epoch performs a forward pass over n examples and d weights, a gradient pass of the same size, and O(d) updates, giving O(epochs * n * d) time. Only the d shadow weights and the binary copy are stored, so space is O(d).",
        uses: [
            "Compressing neural networks for microcontrollers and edge devices",
            "Energy-efficient inference where multiplication becomes a sign flip",
            "A precursor to binary and ternary quantization methods",
        ],
        references: [
            "Courbariaux, Bengio, and David, BinaryConnect: Training Deep Neural Networks with binary weights during propagations, NIPS 2015",
            "Hubara, Courbariaux, Soudry, El-Yaniv, and Bengio, Binarized Neural Networks, NIPS 2016",
        ],
        workedExample:
            "Starting from shadow weights (0.2, -0.3) the binary weights are (+1, -1). On the example (1, 0) with target 2 the prediction is 1, the error is -1, and the gradient pushes the first weight up and the second down. After a few epochs the shadow weights settle near values whose signs predict the targets well, and the final loss is reported with the binary weights ( +1, +1 ).",
    },
    id: "binaryconnect",
    name: "BinaryConnect",
    category: "ml-ai",
    complexity: { time: "O(epochs * n * d)", space: "O(d)" },
    defaultInput: {
        w0: [0.2, -0.3],
        x: [
            [1, 0],
            [0, 1],
            [1, 1],
            [2, 1],
            [1, 2],
            [2, 2],
        ],
        y: [2, 1, 2, 4, 3, 4],
        lr: 0.5,
        epochs: 6,
        clip: 1,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the full-precision shadow weights",
        "binarize the weights to plus or minus one",
        "compute predictions and the loss with the binary weights",
        "compute the gradient of the loss with respect to the binary weights",
        "update the shadow weights by gradient descent",
        "clip the shadow weights to the interval minus one to one",
        "record the loss of this step",
        "done: report the binary weights and the final loss",
    ],
};

export default module;
