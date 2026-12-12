/**
 * darts-neural-architecture-search.ts - Differentiable Architecture Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DARTS replaces a discrete choice of operations with a continuous mixture. On
 * each edge of a cell, every candidate operation gets an architecture weight
 * alpha, and the edge output is the softmax mixture of the operations applied
 * to the input. Operation weights w are trained on the training loss while
 * alpha is trained on a separate validation loss, which is a small bilevel
 * optimization. When the search ends, the operation with the largest alpha on
 * each edge is kept.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * trainSize * edges * ops)
 *   Space: O(edges * ops) for alpha, the mixtures, and w
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per edge and operation shows alpha and its softmax weight.
 *   - A summary row shows the training and validation losses.
 *   - At the end the winning operation on each edge is green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const OPS = ["identity", "relu", "tanh", "square"] as const;

function applyOp(name: string, x: number): number {
    if (name === "identity") return x;
    if (name === "relu") return Math.max(0, x);
    if (name === "tanh") return Math.tanh(x);
    return x * x;
}

function softmax(row: number[]): number[] {
    const max = Math.max(...row);
    const exp = row.map((value) => Math.exp(value - max));
    const total = exp.reduce((a, b) => a + b, 0);
    return exp.map((value) => value / total);
}

function mixed(x: number, alpha: number[][], w: number[][]): number {
    let total = 0;
    for (let e = 0; e < alpha.length; e += 1) {
        const p = softmax(alpha[e] ?? []);
        for (let o = 0; o < OPS.length; o += 1) {
            total += (p[o] ?? 0) * (w[e]?.[o] ?? 0) * applyOp(OPS[o] ?? "identity", x);
        }
    }
    return total;
}

function squaredLoss(points: number[], targets: number[], alpha: number[][], w: number[][]): number {
    let total = 0;
    for (let i = 0; i < points.length; i += 1) {
        total += (mixed(points[i] ?? 0, alpha, w) - (targets[i] ?? 0)) ** 2;
    }
    return total / points.length;
}

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: col,
        y: row,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function makeCells(
    alpha: number[][],
    w: number[][],
    trainLoss: number,
    valLoss: number,
    done: boolean,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const probs = alpha.map((row) => softmax(row));
    for (let e = 0; e < alpha.length; e += 1) {
        const winner = (probs[e] ?? []).indexOf(Math.max(...(probs[e] ?? [0])));
        for (let o = 0; o < OPS.length; o += 1) {
            const state: EntityState = done && o === winner ? "sorted" : o === winner ? "comparing" : "idle";
            cells.push(
                cell(
                    e,
                    o,
                    `${OPS[o]} a=${(alpha[e]?.[o] ?? 0).toFixed(2)} p=${(probs[e]?.[o] ?? 0).toFixed(2)} w=${(w[e]?.[o] ?? 0).toFixed(2)}`,
                    alpha[e]?.[o] ?? 0,
                    state,
                ),
            );
        }
    }
    cells.push(cell(2, 0, `train=${trainLoss.toFixed(4)}`, trainLoss, "highlight"));
    cells.push(cell(2, 1, `val=${valLoss.toFixed(4)}`, valLoss, "highlight"));
    return cells;
}

/** The DARTS generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { steps?: number; lrAlpha?: number; lrW?: number } | null) ?? {};
    const steps = typeof task.steps === "number" ? Math.max(1, Math.min(20, task.steps)) : 8;
    const lrAlpha = typeof task.lrAlpha === "number" ? task.lrAlpha : 0.1;
    const lrW = typeof task.lrW === "number" ? task.lrW : 0.1;
    const trainX = [-1, -0.5, 0, 0.5, 1];
    const trainY = trainX.map((x) => x * x);
    const valX = [-0.8, -0.3, 0.3, 0.8];
    const valY = valX.map((x) => x * x);
    const alpha: number[][] = [
        [0, 0, 0, 0],
        [0, 0, 0, 0],
    ];
    const w: number[][] = [
        [1, 1, 1, 1],
        [1, 1, 1, 1],
    ];

    let step = 0;
    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `DARTS setup: ${trainX.length} training and ${valX.length} validation points, ${OPS.length} operations on ${alpha.length} edges.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { alpha: alpha.map((row) => [...row]), w: w.map((row) => [...row]), ops: [...OPS] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(alpha, w, squaredLoss(trainX, trainY, alpha, w), squaredLoss(valX, valY, alpha, w), false),
        edges: [],
        description: "Initialize every architecture weight to zero, so each edge starts as an even mixture of operations.",
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            alpha: alpha.map((row) => [...row]),
            probs: alpha.map((row) => softmax(row)),
            w: w.map((row) => [...row]),
            trainLoss: squaredLoss(trainX, trainY, alpha, w),
            valLoss: squaredLoss(valX, valY, alpha, w),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(alpha, w, squaredLoss(trainX, trainY, alpha, w), squaredLoss(valX, valY, alpha, w), false),
        edges: [],
        description: "Enter the search loop: alternate training of w and validation of alpha.",
        codeLineNumber: 2,
        layout: "grid",
        meta: {
            alpha: alpha.map((row) => [...row]),
            probs: alpha.map((row) => softmax(row)),
            w: w.map((row) => [...row]),
            trainLoss: squaredLoss(trainX, trainY, alpha, w),
            valLoss: squaredLoss(valX, valY, alpha, w),
        },
    };
    step += 1;

    for (let t = 0; t < steps; t += 1) {
        let trainLoss = squaredLoss(trainX, trainY, alpha, w);
        yield {
            stepNumber: step,
            entities: makeCells(alpha, w, trainLoss, squaredLoss(valX, valY, alpha, w), false),
            edges: [],
            description: `Step ${t + 1}: the mixed output gives training loss ${trainLoss.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                alpha: alpha.map((row) => [...row]),
                probs: alpha.map((row) => softmax(row)),
                w: w.map((row) => [...row]),
                trainLoss,
                valLoss: squaredLoss(valX, valY, alpha, w),
            },
        };
        step += 1;

        const gradW: number[][] = w.map((row) => row.map(() => 0));
        for (let i = 0; i < trainX.length; i += 1) {
            const x = trainX[i] ?? 0;
            const error = mixed(x, alpha, w) - (trainY[i] ?? 0);
            for (let e = 0; e < alpha.length; e += 1) {
                const p = softmax(alpha[e] ?? []);
                for (let o = 0; o < OPS.length; o += 1) {
                    gradW[e]![o] = (gradW[e]?.[o] ?? 0) + (2 * error * (p[o] ?? 0) * applyOp(OPS[o] ?? "identity", x)) / trainX.length;
                }
            }
        }
        for (let e = 0; e < w.length; e += 1) {
            for (let o = 0; o < OPS.length; o += 1) {
                w[e]![o] = (w[e]?.[o] ?? 0) - lrW * (gradW[e]?.[o] ?? 0);
            }
        }
        trainLoss = squaredLoss(trainX, trainY, alpha, w);
        yield {
            stepNumber: step,
            entities: makeCells(alpha, w, trainLoss, squaredLoss(valX, valY, alpha, w), false),
            edges: [],
            description: `Step ${t + 1}: updated the operation weights w by gradient descent; training loss ${trainLoss.toFixed(5)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                alpha: alpha.map((row) => [...row]),
                probs: alpha.map((row) => softmax(row)),
                w: w.map((row) => [...row]),
                trainLoss,
                valLoss: squaredLoss(valX, valY, alpha, w),
            },
        };
        step += 1;

        const valLoss = squaredLoss(valX, valY, alpha, w);
        yield {
            stepNumber: step,
            entities: makeCells(alpha, w, trainLoss, valLoss, false),
            edges: [],
            description: `Step ${t + 1}: evaluate the mixture on the validation split, loss ${valLoss.toFixed(5)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: {
                alpha: alpha.map((row) => [...row]),
                probs: alpha.map((row) => softmax(row)),
                w: w.map((row) => [...row]),
                trainLoss,
                valLoss,
            },
        };
        step += 1;

        const gradAlpha: number[][] = alpha.map((row) => row.map(() => 0));
        for (let i = 0; i < valX.length; i += 1) {
            const x = valX[i] ?? 0;
            const error = mixed(x, alpha, w) - (valY[i] ?? 0);
            for (let e = 0; e < alpha.length; e += 1) {
                const p = softmax(alpha[e] ?? []);
                const edgeMean = OPS.reduce((sum, op, o) => sum + (p[o] ?? 0) * (w[e]?.[o] ?? 0) * applyOp(op, x), 0);
                for (let o = 0; o < OPS.length; o += 1) {
                    const derivative = (p[o] ?? 0) * ((w[e]?.[o] ?? 0) * applyOp(OPS[o] ?? "identity", x) - edgeMean);
                    gradAlpha[e]![o] = (gradAlpha[e]?.[o] ?? 0) + (2 * error * derivative) / valX.length;
                }
            }
        }
        for (let e = 0; e < alpha.length; e += 1) {
            for (let o = 0; o < OPS.length; o += 1) {
                alpha[e]![o] = (alpha[e]?.[o] ?? 0) - lrAlpha * (gradAlpha[e]?.[o] ?? 0);
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(alpha, w, trainLoss, squaredLoss(valX, valY, alpha, w), false),
            edges: [],
            description: `Step ${t + 1}: updated the architecture weights alpha on the validation gradient.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: {
                alpha: alpha.map((row) => [...row]),
                probs: alpha.map((row) => softmax(row)),
                w: w.map((row) => [...row]),
                trainLoss,
                valLoss: squaredLoss(valX, valY, alpha, w),
            },
        };
        step += 1;
    }

    const chosen = alpha.map((row) => OPS[(softmax(row).indexOf(Math.max(...softmax(row))))] ?? "identity");
    yield {
        stepNumber: step,
        entities: makeCells(alpha, w, squaredLoss(trainX, trainY, alpha, w), squaredLoss(valX, valY, alpha, w), true),
        edges: [],
        description: `Done: keep ${chosen.map((op, edge) => `${op} on edge ${edge}`).join(" and ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            alpha: alpha.map((row) => [...row]),
            probs: alpha.map((row) => softmax(row)),
            w: w.map((row) => [...row]),
            trainLoss: squaredLoss(trainX, trainY, alpha, w),
            valLoss: squaredLoss(valX, valY, alpha, w),
            chosen,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Choosing a neural architecture is usually a discrete search, which is expensive and has no gradient. DARTS relaxes the choice: instead of picking one operation, it averages all of them with learned weights. Training then splits into two nested problems, fitting the weights on training data and the architecture weights on validation data, and the final architecture is just the largest weight on each edge.",
        invariants: [
            "The softmax weights on each edge are positive and sum to one.",
            "The architecture gradient is evaluated on the validation split, not the training split.",
            "Discretizing keeps exactly one operation per edge, the one with the largest alpha.",
        ],
        correctness:
            "The bilevel objective is the validation loss minimized over alpha after the weights adapt to the training loss. Alternating one gradient step on each variable is the standard first-order approximation of that problem. The softmax mixture is differentiable in alpha, so the chain rule gives the exact architecture gradient used here. As the search proceeds the mixture sharpens and the argmax operation has the same output as the mixture in the limit of a dominant weight.",
        complexityRationale:
            "Each step evaluates the mixture on every training and validation point, and each evaluation touches every edge and operation, so time is O(steps * trainSize * edges * ops). Storing alpha, w, and the mixtures needs O(edges * ops) space.",
        uses: [
            "Discovering efficient cells for image classification",
            "Automating operation choice in NAS pipelines",
            "Studying the geometry of bilevel optimization in machine learning",
        ],
        references: [
            "Liu, Simonyan, and Yang, DARTS: Differentiable Architecture Search, 2019",
            "Anand et al., One-Shot Differentiable Architecture Search, 2019",
            "Elsken, Metzen, and Hutter, Neural Architecture Search, 2019",
        ],
        workedExample:
            "The target is y = x squared, so the square operation should win. Starting from equal weights, the square edge reduces the loss while identity and relu do not, so the validation gradient raises the square weight. After a few steps each edge keeps square, and the final architecture reproduces the data almost exactly.",
    },
    id: "darts-neural-architecture-search",
    name: "Differentiable Architecture Search",
    category: "ml-ai",
    complexity: { time: "O(steps * trainSize * edges * ops)", space: "O(edges * ops)" },
    defaultInput: { steps: 8, lrAlpha: 0.1, lrW: 0.1 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the training and validation points and the operation set",
        "initialize architecture weights alpha and operation weights w",
        "for each search step",
        "compute the mixed output on the training points",
        "update the operation weights w on the training loss",
        "compute the mixed output on the validation points",
        "update alpha with the gradient of the validation loss",
        "done: keep the operation with the largest alpha on each edge",
    ],
};

export default module;
