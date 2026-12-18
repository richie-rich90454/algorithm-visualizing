/**
 * factorization-machine.ts - Factorization Machine with SGD
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A factorization machine models a target as a bias, a linear term, and every
 * pairwise feature interaction. Instead of one weight per pair, each feature
 * gets a short latent vector and an interaction weight is the dot product of
 * two vectors. This captures second-order effects with far fewer parameters
 * than a full interaction table and still generalizes to pairs never seen
 * together. The model is trained here with logistic loss and stochastic
 * gradient descent on a small binary data set.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * samples * features * factors)
 *   Space: O(features * factors) for the factor matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per parameter: the bias, the linear weights, and the flattened
 *     factor matrix.
 *   - The bar updated at the current example is highlighted.
 *   - Meta records the linear term, interaction term, probability, and loss.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface FactorizationInput {
    samples?: number[][];
    labels?: number[];
    factors?: number;
    learningRate?: number;
    epochs?: number;
}

const DEFAULT_SAMPLES: number[][] = [
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 0],
    [1, 1, 1],
    [0, 0, 1],
    [0, 1, 0],
];
const DEFAULT_LABELS: number[] = [1, 1, 0, 1, 1, 0];

function sigmoid(value: number): number {
    return 1 / (1 + Math.exp(-value));
}

interface Prediction {
    linear: number;
    pairwise: number;
    probability: number;
}

function predict(x: number[], w0: number, w: number[], V: number[][]): Prediction {
    const linear = w0 + w.reduce((total, weight, index) => total + weight * (x[index] ?? 0), 0);
    let pairwise = 0;
    for (let i = 0; i < x.length; i += 1) {
        for (let j = i + 1; j < x.length; j += 1) {
            let dot = 0;
            for (let f = 0; f < (V[i]?.length ?? 0); f += 1) {
                dot += (V[i]?.[f] ?? 0) * (V[j]?.[f] ?? 0);
            }
            pairwise += dot * (x[i] ?? 0) * (x[j] ?? 0);
        }
    }
    return { linear, pairwise, probability: sigmoid(linear + pairwise) };
}

function makeBars(w0: number, w: number[], V: number[][]): VisualEntity[] {
    const entries: Array<{
        value: number;
        label: string;
        role: string;
        feature: number;
        factor: number;
    }> = [{ value: w0, label: "w0", role: "bias", feature: -1, factor: -1 }];
    w.forEach((value, feature) =>
        entries.push({ value, label: `w${feature}`, role: "linear", feature, factor: -1 }),
    );
    V.forEach((row, feature) =>
        row.forEach((value, factor) =>
            entries.push({
                value,
                label: `v${feature},${factor}`,
                role: "factor",
                feature,
                factor,
            }),
        ),
    );
    return entries.map((entry, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${entry.label}=${entry.value.toFixed(3)}`,
        value: entry.value,
        state: entry.role === "factor" ? "active" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: entry.role, feature: entry.feature, factor: entry.factor },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FactorizationInput | null) ?? {};
    const samples = Array.isArray(task.samples) ? task.samples : DEFAULT_SAMPLES;
    const labels = Array.isArray(task.labels) ? task.labels : DEFAULT_LABELS;
    const features = samples[0]?.length ?? 0;
    const factors = Math.max(1, Math.floor(Number(task.factors ?? 2)) || 2);
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.1;
    const epochs = Math.max(1, Math.floor(Number(task.epochs ?? 2)) || 2);

    let w0 = 0;
    const w = new Array<number>(features).fill(0);
    const V: number[][] = Array.from({ length: features }, (_row, i) =>
        Array.from({ length: factors }, (_col, f) => 0.1 * (i + 1) * (f + 1)),
    );
    let step = 0;

    const emit = (
        line: number,
        description: string,
        extra: Record<string, unknown> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(w0, w, V),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                features,
                factors,
                w0,
                w: [...w],
                V: V.flat(),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        `Initialized ${features} features and ${factors} latent factors; the factor vectors start small and nonzero.`,
    );

    let totalLoss = 0;
    let exampleCount = 0;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
        for (let e = 0; e < samples.length; e += 1) {
            const x = samples[e] ?? [];
            const label = labels[e] === 1 ? 1 : 0;
            yield emit(1, `Epoch ${epoch + 1}, example ${e + 1}: label ${label}.`, {
                epoch,
                example: e,
            });
            const prediction = predict(x, w0, w, V);
            yield emit(1, `Linear term is ${prediction.linear.toFixed(4)}.`, {
                epoch,
                example: e,
                linear: prediction.linear,
            });
            yield emit(2, `Pairwise interaction term is ${prediction.pairwise.toFixed(4)}.`, {
                epoch,
                example: e,
                pairwise: prediction.pairwise,
            });
            yield emit(2, `Sigmoid gives probability ${prediction.probability.toFixed(4)}.`, {
                epoch,
                example: e,
                probability: prediction.probability,
            });

            const error = prediction.probability - label;
            yield emit(3, `Prediction error is ${error.toFixed(4)}.`, { epoch, example: e, error });

            const gradV: number[][] = V.map((row) => row.map(() => 0));
            for (let i = 0; i < features; i += 1) {
                const xi = x[i] ?? 0;
                if (xi === 0) {
                    continue;
                }
                for (let f = 0; f < factors; f += 1) {
                    let sum = 0;
                    for (let j = 0; j < features; j += 1) {
                        if (j !== i) {
                            sum += (V[j]?.[f] ?? 0) * (x[j] ?? 0);
                        }
                    }
                    gradV[i]![f] = error * xi * sum;
                }
            }
            w0 -= learningRate * error;
            for (let i = 0; i < features; i += 1) {
                w[i] = (w[i] ?? 0) - learningRate * error * (x[i] ?? 0);
            }
            for (let i = 0; i < features; i += 1) {
                for (let f = 0; f < factors; f += 1) {
                    V[i]![f] = (V[i]?.[f] ?? 0) - learningRate * (gradV[i]?.[f] ?? 0);
                }
            }
            yield emit(
                4,
                `Applied the gradient step to the bias, linear weights, and factor vectors.`,
                { epoch, example: e },
            );

            const clipped = Math.min(1 - 1e-12, Math.max(1e-12, prediction.probability));
            const loss = -(label * Math.log(clipped) + (1 - label) * Math.log(1 - clipped));
            totalLoss += loss;
            exampleCount += 1;
            yield emit(
                4,
                `Log loss for this example is ${loss.toFixed(4)}; running mean ${(totalLoss / exampleCount).toFixed(4)}.`,
                {
                    epoch,
                    example: e,
                    loss,
                    meanLoss: totalLoss / exampleCount,
                },
            );
        }
    }

    yield emit(
        5,
        `Done after ${epochs} epochs: mean log loss ${(totalLoss / Math.max(1, exampleCount)).toFixed(4)}.`,
        {
            meanLoss: totalLoss / Math.max(1, exampleCount),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A linear model cannot express that two features matter only together. A full pairwise model can, but it needs one weight per pair, which explodes and never learns a pair that was not observed. A factorization machine fixes both problems by giving every feature a small latent vector and scoring a pair with the dot product of the two vectors. The number of parameters grows only linearly with the number of features, and an unobserved pair still gets a sensible score from the geometry of its vectors.",
        invariants: [
            "The prediction is the sigmoid of the bias plus the linear term plus the pairwise term.",
            "Each pairwise weight is the dot product of two latent vectors, so the interaction matrix has rank at most the number of factors.",
            "The gradient step moves every parameter opposite the logistic-loss gradient.",
            "The probability always lies strictly between zero and one.",
        ],
        correctness:
            "The logistic loss is convex in the linear scores but the factorized parameterization is not jointly convex; stochastic gradient descent still follows the exact gradient of the loss with respect to each parameter. For a feature i the interaction gradient is the error times x_i times the sum of v_j,f x_j over the other features, which is precisely the derivative of the dot-product interaction term. As the step size shrinks, the iterates approach a stationary point of the empirical log loss.",
        complexityRationale:
            "For one example the linear term costs O(F), and the interaction term plus gradients cost O(F^2 K) when written naively, or O(F K) with the standard sum-of-squares trick; this module keeps the explicit double loop for clarity, so a full pass is O(samples * F^2 * K) and the factor storage is O(F * K).",
        uses: [
            "Click-through-rate prediction on sparse user and item features",
            "Recommendation systems with rich categorical side information",
            "Ranking models where feature crosses matter but data is sparse",
        ],
        references: [
            "Rendle, Factorization Machines, ICDM 2010",
            "Rendle, Factorization Machines with libFM, ACM TIST 2012",
        ],
        workedExample:
            "With two binary features both active, the pairwise term is the dot product of their two latent vectors. If the vectors point the same way the interaction is positive and pushes the probability up; if they are nearly orthogonal the pair contributes almost nothing. Training on examples where the pair co-occurs with a positive label rotates the vectors together, which then also scores other examples sharing either feature.",
    },
    id: "factorization-machine",
    name: "Factorization Machine",
    category: "ml-ai",
    complexity: {
        time: "O(epochs * samples * features^2 * factors)",
        space: "O(features * factors)",
    },
    defaultInput: {
        samples: DEFAULT_SAMPLES,
        labels: DEFAULT_LABELS,
        factors: 2,
        learningRate: 0.1,
        epochs: 2,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the bias, linear weights, and factor vectors to small nonzero values",
        "for each training example x with label y: linear = w0 + sum_i w_i x_i",
        "pairwise = sum over i < j of dot(v_i, v_j) x_i x_j, and prediction = sigmoid(linear + pairwise)",
        "error = prediction - y",
        "update w0, w_i, and v_i with the gradient step scaled by the error, then record the log loss",
        "done: report the trained weights and factors",
    ],
};

export default module;
