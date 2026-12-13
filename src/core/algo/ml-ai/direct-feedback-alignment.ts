/**
 * direct-feedback-alignment.ts - Direct Feedback Alignment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Backpropagation sends the output error backward through the transpose of
 * every weight matrix. Direct Feedback Alignment replaces those transposes
 * with fixed random matrices: the error at the output is pushed through a
 * random feedback matrix to obtain the hidden-layer deltas directly. The
 * forward and update rules are otherwise ordinary gradient steps, so the
 * network can still learn even though the backward path is not the true
 * gradient.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * h * d) for h hidden units and d inputs
 *   Space: O(h * d + h) for the weights and the feedback matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show hidden activations, output weights, hidden deltas, and the
 *     norm of the input weight rows at each phase of an epoch.
 *   - meta carries the output, error, loss, and weight norms per frame.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface FeedbackInput {
    x?: number[];
    target?: number;
    hidden?: number;
    lr?: number;
    epochs?: number;
    seed?: number;
}

interface Net {
    wIn: number[][];
    bIn: number[];
    wOut: number[];
    bOut: number;
    feedback: number[];
}

/** Small deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return (s + 0.5) / 4294967296;
    };
}

/** Standard normal draw by the Box-Muller transform. */
function randn(rng: () => number): number {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function bars(values: number[], prefix: string, active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `${prefix}-${index}`,
        type: "bar" as const,
        label: `${prefix}[${index}]=${value.toFixed(3)}`,
        value,
        state: index === active ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

function rowNorms(matrix: number[][]): number[] {
    return matrix.map((row) => Math.sqrt(row.reduce((acc, value) => acc + value * value, 0)));
}

function forward(net: Net, x: number[]): { z: number[]; a: number[]; output: number } {
    const h = net.bIn.length;
    const z: number[] = [];
    const a: number[] = [];
    for (let i = 0; i < h; i += 1) {
        let sum = net.bIn[i] ?? 0;
        const row = net.wIn[i] ?? [];
        for (let j = 0; j < x.length; j += 1) {
            sum += (row[j] ?? 0) * (x[j] ?? 0);
        }
        z.push(sum);
        a.push(Math.tanh(sum));
    }
    let output = net.bOut;
    for (let i = 0; i < h; i += 1) {
        output += (net.wOut[i] ?? 0) * (a[i] ?? 0);
    }
    return { z, a, output };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FeedbackInput | null) ?? {};
    const x = Array.isArray(task.x) ? task.x.filter((v) => typeof v === "number") : [1, -0.5];
    const target = typeof task.target === "number" ? task.target : 0.8;
    const hidden = Math.max(1, Math.min(8, Math.floor(Number(task.hidden ?? 3)) || 3));
    const lr = typeof task.lr === "number" ? task.lr : 0.08;
    const epochs = Math.max(1, Math.min(20, Math.floor(Number(task.epochs ?? 6)) || 6));
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 42)) || 42);
    const rng = makeRng(seed);

    const d = Math.max(1, x.length);
    const net: Net = {
        wIn: Array.from({ length: hidden }, () => Array.from({ length: d }, () => 0.5 * randn(rng))),
        bIn: Array.from({ length: hidden }, () => 0.1 * randn(rng)),
        wOut: Array.from({ length: hidden }, () => 0.5 * randn(rng)),
        bOut: 0.1 * randn(rng),
        feedback: Array.from({ length: hidden }, () => randn(rng)),
    };

    const initial = forward(net, x);
    const initialLoss = 0.5 * (target - initial.output) * (target - initial.output);
    let step = 0;

    yield {
        stepNumber: step,
        entities: [...bars(net.wOut, "wOut", -1), ...bars(net.feedback, "feedback", -1)],
        edges: [],
        description: `Initialized ${hidden} hidden units and a fixed random feedback matrix; initial loss ${initialLoss.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { loss: initialLoss, output: initial.output, error: target - initial.output, epoch: 0, wInNorm: Math.sqrt(rowNorms(net.wIn).reduce((a, b) => a + b * b, 0)) },
    };
    step += 1;

    let loss = initialLoss;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
        yield {
            stepNumber: step,
            entities: bars(net.wOut, "wOut", -1),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs} begins with loss ${loss.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { loss, epoch: epoch + 1, epochs, wInNorm: Math.sqrt(rowNorms(net.wIn).reduce((a, b) => a + b * b, 0)) },
        };
        step += 1;

        const { a, output } = forward(net, x);
        const error = target - output;
        loss = 0.5 * error * error;
        yield {
            stepNumber: step,
            entities: bars(a, "hidden", -1),
            edges: [],
            description: `Forward pass: hidden activations ${a.map((v) => v.toFixed(3)).join(", ")}, output ${output.toFixed(4)}, error ${error.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { loss, output, error, epoch: epoch + 1, wInNorm: Math.sqrt(rowNorms(net.wIn).reduce((a2, b) => a2 + b * b, 0)) },
        };
        step += 1;

        for (let i = 0; i < hidden; i += 1) {
            net.wOut[i] = (net.wOut[i] ?? 0) + lr * error * (a[i] ?? 0);
        }
        net.bOut += lr * error;
        yield {
            stepNumber: step,
            entities: bars(net.wOut, "wOut", -1),
            edges: [],
            description: `Updated the output weights with learning rate ${lr} times error ${error.toFixed(4)} times each activation.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { loss, error, epoch: epoch + 1, outputDelta: lr * error, wInNorm: Math.sqrt(rowNorms(net.wIn).reduce((a2, b) => a2 + b * b, 0)) },
        };
        step += 1;

        const delta = net.feedback.map((value, i) => value * error * (1 - (a[i] ?? 0) * (a[i] ?? 0)));
        yield {
            stepNumber: step,
            entities: bars(delta, "delta", -1),
            edges: [],
            description: `Hidden deltas from the fixed feedback path: ${delta.map((v) => v.toFixed(3)).join(", ")}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { loss, error, epoch: epoch + 1, deltaNorm: Math.sqrt(delta.reduce((acc, v) => acc + v * v, 0)), wInNorm: Math.sqrt(rowNorms(net.wIn).reduce((a2, b) => a2 + b * b, 0)) },
        };
        step += 1;

        for (let i = 0; i < hidden; i += 1) {
            const row = net.wIn[i] ?? [];
            for (let j = 0; j < d; j += 1) {
                row[j] = (row[j] ?? 0) + lr * (delta[i] ?? 0) * (x[j] ?? 0);
            }
            net.bIn[i] = (net.bIn[i] ?? 0) + lr * (delta[i] ?? 0);
        }
        const nextLoss = 0.5 * (target - forward(net, x).output) ** 2;
        yield {
            stepNumber: step,
            entities: bars(rowNorms(net.wIn), "wInRow", -1),
            edges: [],
            description: `Updated the input weights; loss after epoch ${epoch + 1} is ${nextLoss.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { loss: nextLoss, epoch: epoch + 1, wInNorm: Math.sqrt(rowNorms(net.wIn).reduce((a2, b) => a2 + b * b, 0)) },
        };
        step += 1;
        loss = nextLoss;
    }

    yield {
        stepNumber: step,
        entities: [...bars(net.wOut, "wOut", -1), ...bars(rowNorms(net.wIn), "wInRow", -1)],
        edges: [],
        description: `Done after ${epochs} epochs: final loss ${loss.toFixed(6)}, input weight norm ${Math.sqrt(rowNorms(net.wIn).reduce((a, b) => a + b * b, 0)).toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            loss,
            epochs,
            wInNorm: Math.sqrt(rowNorms(net.wIn).reduce((a, b) => a + b * b, 0)),
            wOutNorm: Math.sqrt(net.wOut.reduce((acc, v) => acc + v * v, 0)),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Backpropagation needs the transpose of each weight matrix to carry the error backward. Direct Feedback Alignment asks whether that exact transpose matters: it sends the output error through a fixed random matrix instead. If the random projection still points roughly opposite the true gradient, the hidden weights move in a useful direction and the network learns without ever using the forward weights in the backward pass.",
        invariants: [
            "The feedback matrix is drawn once and never changes during training.",
            "Each hidden delta equals the feedback entry times the output error times one minus the squared activation.",
            "The output weights follow the exact gradient of the squared error, while the input weights follow the random feedback direction.",
        ],
        correctness:
            "For the output layer the update is the true gradient of the half-squared error. For the hidden layer the algorithm substitutes a fixed random vector for the transposed output weights. There is no guarantee of exact descent, but when the random feedback is positively aligned with the forward weights on average, the expected update has a positive projection onto the negative gradient. On this small regression task the loss therefore decreases steadily, which the frames show numerically rather than by appeal to a proof.",
        complexityRationale:
            "Each epoch performs one forward pass and one update over the h-by-d input weights and the h output weights, so time is O(epochs * h * d). Storage is the input matrix, the output vector, and the feedback vector, O(h * d + h).",
        uses: [
            "Training deep networks when the backward transpose is expensive or unavailable",
            "Biologically motivated models of credit assignment in the brain",
            "Neuromorphic hardware where the backward path is fixed wiring",
        ],
        references: [
            "Nokland, Direct Feedback Alignment Provides Learning in Deep Neural Networks, 2016",
            "Lillicrap, Cownden, Tweed, and Akerman, Random Synaptic Feedback Weights Support Error Backpropagation for Deep Learning, 2016",
        ],
        workedExample:
            "With inputs (1, -0.5), a target of 0.8, and three hidden units, the first forward pass might give an output near 0.1 and an error near 0.7. The output weights move up by the learning rate times 0.7 times each activation, while the hidden deltas come from the fixed feedback entries rather than the output weights.",
    },
    id: "direct-feedback-alignment",
    name: "Direct Feedback Alignment",
    category: "ml-ai",
    complexity: { time: "O(epochs * h * d)", space: "O(h * d + h)" },
    defaultInput: { x: [1, -0.5], target: 0.8, hidden: 3, lr: 0.08, epochs: 6, seed: 42 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the input weights, output weights, and a fixed random feedback matrix",
        "for each epoch of training",
        "run the forward pass to get hidden activations and the output",
        "compute the output error and update the output weights along it",
        "push the error through the fixed feedback matrix to get each hidden delta",
        "update the input weights with the hidden delta times the input, then record the loss",
        "done: report the final loss and weight norms",
    ],
};

export default module;
