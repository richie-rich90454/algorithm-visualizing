/**
 * forward-forward.ts - Forward-Forward Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The forward-forward algorithm trains a layer without a backward pass. A
 * positive batch and a negative batch are pushed through the layer, and each
 * pass is scored by "goodness", the mean squared output. The weights are then
 * nudged to raise the goodness of positive data above a threshold and lower
 * the goodness of negative data below it, using only quantities available
 * locally in that layer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * samples * d_in * d_out)
 *   Space: O(d_in * d_out)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per weight shows its current value.
 *   - The cell changed most recently is yellow; settled cells are green.
 *   - The final frame reports the positive-negative goodness margin.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

export type Matrix = number[][];

export interface ForwardForwardInput {
    positives?: number[][];
    negatives?: number[][];
    epochs?: number;
    learningRate?: number;
    threshold?: number;
    seed?: number;
}

function makeUniform(seed: number): () => number {
    let state = (seed >>> 0) || 1;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return (state + 0.5) / 4294967296;
    };
}

export function matVec(weights: Matrix, vector: number[]): number[] {
    return weights.map((row) => row.reduce((sum, weight, j) => sum + weight * (vector[j] ?? 0), 0));
}

/** Mean squared output: the goodness of one activation vector. */
export function goodness(activation: number[]): number {
    if (activation.length === 0) {
        return 0;
    }
    return activation.reduce((sum, value) => sum + value * value, 0) / activation.length;
}

function outer(activation: number[], input: number[]): Matrix {
    return activation.map((value) => input.map((entry) => value * entry));
}

function addMatrix(target: Matrix, source: Matrix, scale: number): Matrix {
    return target.map((row, i) => row.map((value, j) => value + scale * ((source[i] ?? [])[j] ?? 0)));
}

/**
 * One forward-forward update for a single linear layer.
 * Returns the new weights plus the goodness of each pass.
 */
export function forwardForwardStep(
    weights: Matrix,
    positive: number[],
    negative: number[],
    learningRate: number,
    threshold: number,
): { weights: Matrix; positiveGoodness: number; negativeGoodness: number } {
    const hPositive = matVec(weights, positive);
    const hNegative = matVec(weights, negative);
    const positiveGoodness = goodness(hPositive);
    const negativeGoodness = goodness(hNegative);
    const scale = learningRate / Math.max(1, weights[0]?.length ?? 1);
    let next = weights;
    if (positiveGoodness < threshold) {
        next = addMatrix(next, outer(hPositive, positive), scale);
    }
    if (negativeGoodness > threshold) {
        next = addMatrix(next, outer(hNegative, negative), -scale);
    }
    return { weights: next, positiveGoodness, negativeGoodness };
}

function makeCells(weights: Matrix, current: [number, number]): VisualEntity[] {
    const entities: VisualEntity[] = [];
    weights.forEach((row, i) => {
        row.forEach((value, j) => {
            const state: EntityState = i === current[0] && j === current[1] ? "comparing" : "sorted";
            entities.push({
                id: `cell-${i}-${j}`,
                type: "cell",
                label: `w${i}${j} ${value.toFixed(4)}`,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ForwardForwardInput | null) ?? {};
    const positives: number[][] = Array.isArray(task.positives) && task.positives.length > 0
        ? task.positives
        : [
              [1, 0.2],
              [0.9, 0.1],
          ];
    const negatives: number[][] = Array.isArray(task.negatives) && task.negatives.length > 0
        ? task.negatives
        : [
              [-0.2, 1],
              [-0.1, 0.9],
          ];
    const epochs = Math.max(1, Math.min(50, Math.floor(task.epochs ?? 6)));
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.1;
    const threshold = typeof task.threshold === "number" ? task.threshold : 0.5;
    const seed = typeof task.seed === "number" ? (task.seed >>> 0) : 12345;
    const uniform = makeUniform(seed);
    const dIn = positives[0]?.length ?? 2;
    let weights: Matrix = Array.from({ length: 2 }, () => Array.from({ length: dIn }, () => (uniform() - 0.5) * 0.2));

    const meanGoodness = (samples: number[][]): { value: number; activations: number[][] } => {
        const activations = samples.map((sample) => matVec(weights, sample));
        const value = activations.reduce((sum, activation) => sum + goodness(activation), 0) / Math.max(1, samples.length);
        return { value, activations };
    };

    let step = 0;
    const emit = (current: [number, number], description: string, codeLineNumber: number, extra: Record<string, MetaValue>): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(weights, current),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: weights.length,
            cols: dIn,
            weights: weights.flat(),
            threshold,
            ...extra,
        },
    });

    yield emit([-1, -1], `Forward-forward with ${positives.length} positive and ${negatives.length} negative samples.`, 0, { positiveGoodness: 0, negativeGoodness: 0, margin: 0 });
    yield emit([-1, -1], `Initialized a ${weights.length} by ${dIn} weight matrix from seed ${seed}.`, 1, { positiveGoodness: 0, negativeGoodness: 0, margin: 0 });

    for (let epoch = 1; epoch <= epochs; epoch += 1) {
        const positivePass = meanGoodness(positives);
        yield emit([-1, -1], `Epoch ${epoch} positive goodness ${positivePass.value.toFixed(4)} against threshold ${threshold}.`, 2, { positiveGoodness: positivePass.value, negativeGoodness: 0, margin: 0 });

        const negativePass = meanGoodness(negatives);
        yield emit([-1, -1], `Epoch ${epoch} negative goodness ${negativePass.value.toFixed(4)}.`, 3, { positiveGoodness: positivePass.value, negativeGoodness: negativePass.value, margin: positivePass.value - negativePass.value });

        const positiveTerm = positivePass.value < threshold
            ? positivePass.activations.reduce((acc, activation, i) => addMatrix(acc, outer(activation, positives[i] ?? []), 1), weights.map((row) => row.map(() => 0)))
            : weights.map((row) => row.map(() => 0));
        yield emit([0, 0], positivePass.value < threshold ? "Positive goodness is low, so its outer products are added." : "Positive goodness already clears the threshold; no positive term.", 4, { positiveGoodness: positivePass.value, negativeGoodness: negativePass.value, margin: positivePass.value - negativePass.value, positiveTerm: positiveTerm.flat() });

        const negativeTerm = negativePass.value > threshold
            ? negativePass.activations.reduce((acc, activation, i) => addMatrix(acc, outer(activation, negatives[i] ?? []), 1), weights.map((row) => row.map(() => 0)))
            : weights.map((row) => row.map(() => 0));
        yield emit([1, 0], negativePass.value > threshold ? "Negative goodness is high, so its outer products are subtracted." : "Negative goodness already sits below the threshold; no negative term.", 5, { positiveGoodness: positivePass.value, negativeGoodness: negativePass.value, margin: positivePass.value - negativePass.value, negativeTerm: negativeTerm.flat() });

        const scale = learningRate / Math.max(1, dIn);
        weights = addMatrix(addMatrix(weights, positiveTerm, scale), negativeTerm, -scale);
        yield emit([1, 1], `Applied a learning rate of ${learningRate} over ${dIn} inputs.`, 6, { positiveGoodness: positivePass.value, negativeGoodness: negativePass.value, margin: positivePass.value - negativePass.value });

        const after = meanGoodness(positives).value - meanGoodness(negatives).value;
        yield emit([-1, -1], `Epoch ${epoch} margin ${after.toFixed(4)}.`, 7, { positiveGoodness: positivePass.value, negativeGoodness: negativePass.value, margin: after, epoch });
    }

    const finalPositive = meanGoodness(positives).value;
    const finalNegative = meanGoodness(negatives).value;
    yield emit([-1, -1], `Done: weights ${weights.flat().map((value) => value.toFixed(3)).join(", ")} with margin ${(finalPositive - finalNegative).toFixed(4)}.`, 8, { positiveGoodness: finalPositive, negativeGoodness: finalNegative, margin: finalPositive - finalNegative, done: true });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Backpropagation needs the whole network before any weight can change. Forward-forward asks each layer to judge its own output instead: a good representation gives positive data a large mean squared activation and negative data a small one. Pushing the two apart with a local threshold rule trains useful features one layer at a time, without ever transporting an error signal backward.",
        invariants: [
            "Goodness is the mean squared activation and is therefore nonnegative.",
            "A positive update is applied only when positive goodness is below the threshold.",
            "A negative update is applied only when negative goodness is above the threshold.",
            "Every weight change uses only that layer's inputs and activations.",
        ],
        correctness:
            "The goodness of a linear layer is half the squared norm of its output divided by the width. Its gradient with respect to the weights is the outer product of the output and the input over the width. Adding that term when positive goodness is too small increases the positive output norm, and subtracting it when negative goodness is too large decreases the negative output norm. For orthogonal positive and negative inputs the change in the margin is a sum of two positive squares, so the separation strictly increases whenever both rules fire. This is the local objective the layer is trained on.",
        complexityRationale:
            "Each pass costs one matrix-vector product of d_in times d_out. With S samples and E epochs both passes and the outer-product update are repeated E times, giving O(E S d_in d_out) time; the weight matrix is the only persistent state.",
        uses: [
            "Energy-efficient training without a backward pass",
            "Biologically motivated local learning rules",
            "Layer-wise pretraining of deep networks",
        ],
        references: [
            "Hinton, The Forward-Forward Algorithm, arXiv 2022",
            "Bengio et al., Towards Biologically Plausible Deep Learning, arXiv 2015",
        ],
        workedExample:
            "Take the identity weights, a positive input (0.1, 0), a negative input (1, 0), and threshold 0.5. Positive goodness is 0.01 and negative goodness is 1, so both rules fire. The positive outer product raises the first weight while the negative outer product lowers it, increasing the margin from about negative 1 to a larger value in one step.",
    },
    id: "forward-forward",
    name: "Forward-Forward Learning",
    category: "ml-ai",
    complexity: { time: "O(epochs * samples * d_in * d_out)", space: "O(d_in * d_out)" },
    defaultInput: {
        positives: [
            [1, 0.2],
            [0.9, 0.1],
        ],
        negatives: [
            [-0.2, 1],
            [-0.1, 0.9],
        ],
        epochs: 6,
        learningRate: 0.1,
        threshold: 0.5,
        seed: 12345,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the positive and negative samples, the learning rate, the threshold, and the epoch count",
        "initialize the weight matrix to small values from the seed",
        "compute the positive goodness as the mean squared output",
        "compute the negative goodness the same way",
        "if positive goodness is below the threshold, add its summed outer products",
        "if negative goodness is above the threshold, subtract its summed outer products",
        "update the weights by the learning rate over the input dimension times the combined direction",
        "record the weights, both goodness values, and their margin",
        "done: report the final weights and the positive-negative margin",
    ],
};

export default module;
