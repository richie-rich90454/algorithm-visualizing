/**
 * neural-process.ts - Conditional Neural Process
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A conditional neural process learns a distribution over functions from a
 * handful of observations. Each context point (x, y) is passed through a small
 * encoder, and the encodings are averaged into one representation r. A decoder
 * takes r together with a target input x* and outputs a predictive mean and
 * standard deviation. Unlike a Gaussian process, nothing is inverted at test
 * time: the cost is a fixed forward pass, which is what makes the model an
 * amortized alternative to exact Bayesian regression.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C * d + T * d) for C context points and T targets
 *   Space: O(d) for the representation plus O(T) predictions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Context points appear as observed nodes and the representation as one
 *     aggregate node.
 *   - Each target appears at its mean with a label carrying mean and sigma.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Pair = [number, number];

interface NeuralProcessInput {
    context?: Pair[];
    targets?: number[];
    encoder?: number[][];
    encoderBias?: number[];
    decoder?: number[][];
    decoderBias?: number[];
    meanWeights?: number[];
    meanBias?: number;
    sigmaWeights?: number[];
    sigmaBias?: number;
}

function softplus(x: number): number {
    return x > 30 ? x : Math.log1p(Math.exp(x));
}

function linear(weights: number[] | undefined, values: number[], bias = 0): number {
    let sum = bias;
    for (let i = 0; i < values.length; i += 1) sum += (weights?.[i] ?? 0) * (values[i] ?? 0);
    return sum;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NeuralProcessInput | null) ?? {};
    const context: Pair[] = task.context ?? [
        [-1, 0.5],
        [0, -0.2],
        [1, 0.8],
    ];
    const targets: number[] = task.targets ?? [-1.5, -0.75, 0, 0.75, 1.5];
    const encoder: number[][] = task.encoder ?? [
        [0.8, -0.3],
        [0.2, 0.9],
    ];
    const encoderBias: number[] = task.encoderBias ?? [0.1, -0.1];
    const decoder: number[][] = task.decoder ?? [
        [0.5, -0.4, 0.8],
        [0.3, 0.6, -0.7],
    ];
    const decoderBias: number[] = task.decoderBias ?? [0.05, -0.05];
    const meanWeights: number[] = task.meanWeights ?? [0.9, -0.6];
    const meanBias = typeof task.meanBias === "number" ? task.meanBias : 0.1;
    const sigmaWeights: number[] = task.sigmaWeights ?? [-0.2, 0.4];
    const sigmaBias = typeof task.sigmaBias === "number" ? task.sigmaBias : -0.5;

    const encode = (x: number, y: number): number[] => [
        Math.tanh(linear(encoder[0], [x, y], encoderBias[0] ?? 0)),
        Math.tanh(linear(encoder[1], [x, y], encoderBias[1] ?? 0)),
    ];

    const encoded = context.map(([x, y]) => encode(x, y));
    const r = [0, 1].map((dim) => encoded.reduce((sum, h) => sum + (h[dim] ?? 0), 0) / Math.max(1, encoded.length));

    const predict = (x: number): { mean: number; sigma: number; hidden: number[] } => {
        const hidden = [
            Math.tanh(linear(decoder[0], [r[0] ?? 0, r[1] ?? 0, x], decoderBias[0] ?? 0)),
            Math.tanh(linear(decoder[1], [r[0] ?? 0, r[1] ?? 0, x], decoderBias[1] ?? 0)),
        ];
        const mean = linear(meanWeights, hidden, meanBias);
        const sigma = softplus(linear(sigmaWeights, hidden, sigmaBias)) + 0.05;
        return { mean, sigma, hidden };
    };

    const predictions = targets.map((x) => ({ x, ...predict(x) }));

    let step = 0;
    let revealedContext = 0;
    let aggregateDone = false;
    let revealedTargets = 0;
    let targetStage = 0;

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = context.map((point, index) => ({
            id: `context-${index}`,
            type: "node",
            label: `c${index}: (${point[0].toFixed(2)}, ${point[1].toFixed(2)})`,
            value: [point[0], point[1]],
            state: (index < revealedContext ? "visited" : "idle") as EntityState,
            x: point[0] * 10 + 50,
            y: point[1] * 10 + 50,
            width: 0,
            height: 0,
            metadata: { index, kind: "context" },
        }));
        out.push({
            id: "representation",
            type: "node",
            label: aggregateDone ? `r=[${r.map((v) => v.toFixed(2)).join(",")}]` : "r=?",
            value: r.slice(),
            state: aggregateDone ? "active" : "idle",
            x: 50,
            y: 50,
            width: 0,
            height: 0,
            metadata: { kind: "representation" },
        });
        for (let index = 0; index < revealedTargets; index += 1) {
            const p = predictions[index] as { x: number; mean: number; sigma: number };
            out.push({
                id: `target-${index}`,
                type: "node",
                label: targetStage >= 2 ? `x*=${p.x}: ${p.mean.toFixed(2)} +- ${p.sigma.toFixed(2)}` : targetStage === 1 ? `x*=${p.x}: mu=${p.mean.toFixed(2)}` : `x*=${p.x}`,
                value: { x: p.x, mean: p.mean, sigma: p.sigma },
                state: (targetStage >= 2 ? "sorted" : "comparing") as EntityState,
                x: p.x * 10 + 50,
                y: p.mean * 10 + 50,
                width: 0,
                height: 0,
                metadata: { index, kind: "target", mean: p.mean, sigma: p.sigma },
            });
        }
        return out;
    };

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        context,
        targets,
        representation: r,
        predictions: predictions.map((p) => ({ x: p.x, mean: p.mean, sigma: p.sigma })),
        ...extra,
    });

    const frame = (description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step,
        entities: entities(),
        edges: [],
        description,
        codeLineNumber,
        layout: "point",
        meta: meta(),
    });

    yield frame(`Initialize ${context.length} context points and ${targets.length} target inputs.`, 0);
    step += 1;

    for (let index = 0; index < context.length; index += 1) {
        const h = encoded[index] as number[];
        revealedContext = index + 1;
        yield frame(`Encode context point ${index} into [${h.map((v) => v.toFixed(3)).join(", ")}].`, 1);
        step += 1;
    }

    aggregateDone = true;
    yield frame(`Average the encodings into r = [${r.map((v) => v.toFixed(3)).join(", ")}].`, 2);
    step += 1;

    for (let index = 0; index < targets.length; index += 1) {
        const x = targets[index] ?? 0;
        revealedTargets = index + 1;
        targetStage = 0;
        yield frame(`Concatenate r with target input ${x.toFixed(2)}.`, 3);
        step += 1;

        targetStage = 1;
        const p = predictions[index] as { mean: number; sigma: number };
        yield frame(`Decode target ${x.toFixed(2)} to mean ${p.mean.toFixed(3)}.`, 4);
        step += 1;

        targetStage = 2;
        yield frame(`Turn the decoded scale into sigma ${p.sigma.toFixed(3)} with softplus.`, 5);
        step += 1;
    }

    yield frame(`Done: the decoder returns a mean and standard deviation at every target.`, 6);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A neural process treats a set of observations as a summary and predicts new outputs from that summary. The encoder compresses each observed pair into a vector, the mean pools them into one representation, and the decoder turns the representation plus a target input into a mean and a spread. Because the summary is a fixed-size vector, prediction cost does not grow with the number of stored points.",
        invariants: [
            "The representation is the arithmetic mean of the encoded context points, so it is invariant to their order.",
            "The predictive standard deviation is the softplus of a decoded value plus a small floor, so it is always positive.",
            "Each target's prediction depends only on the representation and its own input.",
        ],
        correctness:
            "The encoder and decoder are deterministic functions, so the only aggregation step is the mean, which is permutation-invariant over the context set. The mean and scale are read from the same hidden vector, and softplus maps any real number to a positive scale, making (mean, sigma) a valid Gaussian predictive distribution. The visualized values are the exact forward pass of these formulas.",
        complexityRationale:
            "Encoding C context points and decoding T targets each costs O(d) for representation width d, giving O(C d + T d) time. Only the representation and the T predictions are stored, so space is O(d + T).",
        uses: [
            "Few-shot regression and function approximation",
            "Amortized Bayesian inference where fast test-time prediction matters",
            "Meta-learning over small datasets",
        ],
        references: [
            "Garnelo et al., Conditional Neural Processes, ICML 2018",
            "Garnelo et al., Neural Processes, 2018",
        ],
        workedExample:
            "With three context points the encoder produces three vectors whose mean is r. For a target at x* = 0.75 the decoder mixes r and the target input, giving a mean near the observed trend and a sigma that grows for targets far from the context.",
    },
    id: "neural-process",
    name: "Conditional Neural Process",
    category: "ml-ai",
    complexity: { time: "O(C * d + T * d)", space: "O(d + T)" },
    defaultInput: {
        context: [
            [-1, 0.5],
            [0, -0.2],
            [1, 0.8],
        ],
        targets: [-1.5, -0.75, 0, 0.75, 1.5],
        encoder: [
            [0.8, -0.3],
            [0.2, 0.9],
        ],
        encoderBias: [0.1, -0.1],
        decoder: [
            [0.5, -0.4, 0.8],
            [0.3, 0.6, -0.7],
        ],
        decoderBias: [0.05, -0.05],
        meanWeights: [0.9, -0.6],
        meanBias: 0.1,
        sigmaWeights: [-0.2, 0.4],
        sigmaBias: -0.5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the context set and target inputs",
        "for each context point, encode (x, y) through the encoder",
        "average the encodings into a single representation",
        "for each target input, concatenate the representation with x",
        "decode the pair into a predictive mean",
        "map the decoded scale through softplus to a standard deviation",
        "done: return the predictive distribution at every target",
    ],
};

export default module;
