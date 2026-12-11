/**
 * squeeze-excitation-network.ts - Squeeze-and-Excitation Channel Recalibration
 *
 * A squeeze-and-excitation block summarizes each convolutional channel with a
 * global average, learns a small bottleneck that scores every channel, and
 * multiplies the original channels by the resulting sigmoid gates. The demo
 * runs one block over a six-channel descriptor vector with a reduction ratio
 * of two and seeded weights, so every frame is reproducible.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Small deterministic PRNG so the random weights are reproducible. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function sigmoid(x: number): number {
    const clamped = Math.max(-60, Math.min(60, x));
    return 1 / (1 + Math.exp(-clamped));
}

function makeBars(
    channels: number[],
    gate: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    return channels.map((value, index) => {
        let state: EntityState = done ? "sorted" : "idle";
        if (!done && index === active) {
            state = "active";
        }
        return {
            id: `channel-${index}`,
            type: "bar" as const,
            label: value.toFixed(3),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, pooled: value, gate: gate[index] ?? 0 },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { channels?: number[]; reduction?: number } | null) ?? {};
    const channels: number[] = Array.isArray(task.channels)
        ? task.channels.map(Number)
        : [0.8, -0.3, 1.2, 0.1, -0.9, 0.5];
    const c = channels.length;
    const reduction = Math.max(
        1,
        Math.floor(typeof task.reduction === "number" ? task.reduction : 2),
    );
    const hidden = Math.max(1, Math.ceil(c / reduction));

    const rng = mulberry32(0x5eed);
    const weights1 = Array.from({ length: hidden }, () =>
        Array.from({ length: c }, () => rng() * 2 - 1),
    );
    const weights2 = Array.from({ length: c }, () =>
        Array.from({ length: hidden }, () => rng() * 2 - 1),
    );

    const gate = new Array<number>(c).fill(0);
    const scaled = channels.slice();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(channels, gate, -1, false),
        edges: [],
        description: `Squeeze-and-excitation over ${c} channels with reduction ratio ${reduction} (${hidden} bottleneck units).`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            channels: c,
            reduction,
            hidden,
            weights1: weights1.map((row) => row.slice()),
            weights2: weights2.map((row) => row.slice()),
        },
    };
    step += 1;

    const descriptor: number[] = [];
    for (let index = 0; index < c; index += 1) {
        descriptor.push(channels[index] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(channels, gate, index, false),
            edges: [],
            description: `Squeeze: channel ${index} averages to ${(channels[index] ?? 0).toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { descriptor: descriptor.slice(), gate: gate.slice() },
        };
        step += 1;
    }

    const preActivation = weights1.map((row) =>
        row.reduce((sum, weight, index) => sum + weight * (descriptor[index] ?? 0), 0),
    );
    yield {
        stepNumber: step,
        entities: makeBars(channels, gate, -1, false),
        edges: [],
        description: `Excitation: the first matrix projects ${c} descriptors down to ${hidden} values.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { preActivation: preActivation.slice(), gate: gate.slice() },
    };
    step += 1;

    const bottleneck = preActivation.map((value) => Math.max(0, value));
    yield {
        stepNumber: step,
        entities: makeBars(channels, gate, -1, false),
        edges: [],
        description: `ReLU keeps the positive bottleneck activations ${bottleneck.map((v) => v.toFixed(3)).join(", ")}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { bottleneck: bottleneck.slice(), gate: gate.slice() },
    };
    step += 1;

    const scores = weights2.map((row) =>
        row.reduce((sum, weight, index) => sum + weight * (bottleneck[index] ?? 0), 0),
    );
    yield {
        stepNumber: step,
        entities: makeBars(channels, gate, -1, false),
        edges: [],
        description: `The second matrix projects the bottleneck back to ${c} channel scores.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { scores: scores.slice(), gate: gate.slice() },
    };
    step += 1;

    for (let index = 0; index < c; index += 1) {
        gate[index] = sigmoid(scores[index] ?? 0);
    }
    yield {
        stepNumber: step,
        entities: makeBars(channels, gate, -1, false),
        edges: [],
        description: `Sigmoid turns the scores into gates between zero and one.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { gate: gate.slice() },
    };
    step += 1;

    for (let index = 0; index < c; index += 1) {
        scaled[index] = (channels[index] ?? 0) * (gate[index] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(channels, gate, index, false),
            edges: [],
            description: `Rescale: channel ${index} becomes ${(scaled[index] ?? 0).toFixed(4)} after multiplying by its gate.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { scaled: scaled.slice(), gate: gate.slice() },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(channels, gate, -1, true),
        edges: [],
        description: `Recalibrated ${c} channels with gates ${gate.map((v) => v.toFixed(3)).join(", ")}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { gate: gate.slice(), scaled: scaled.slice() },
    };
}

/** The squeeze-and-excitation block. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A convolution treats every channel the same when it mixes them, but some channels carry much more useful signal than others. Squeeze-and-excitation first compresses each channel to a single number, then learns a tiny two-layer network that decides how much each channel deserves, and finally rescales the channels by those decisions.",
        invariants: [
            "The squeeze descriptor has one entry per channel and no spatial extent.",
            "Every gate is a sigmoid output, so it lies strictly between zero and one.",
            "The rescaled channel is the original channel multiplied by its gate.",
        ],
        correctness:
            "The forward pass is a composition of a global average, a bottleneck linear map, a ReLU, an expanding linear map, and a sigmoid, so each output gate is a deterministic function of the whole descriptor vector. Multiplying by a gate in (0, 1) can only shrink a channel, which keeps the block's output bounded by its input. The backward pass through the same expression is what lets the gates learn which channels to amplify.",
        complexityRationale:
            "The squeeze averages c values, the two projections cost c times hidden multiply-adds each, and the rescale touches c values, so time is O(c * hidden) with hidden about c over the reduction ratio. Storage is O(c * hidden) for the two weight matrices.",
        uses: [
            "Channel attention inside residual image classifiers",
            "Cheap feature recalibration on mobile and embedded vision models",
            "A compact example of gating in neural network design",
        ],
        references: [
            "Hu, Shen, and Sun, Squeeze-and-Excitation Networks, CVPR 2018",
            "Han, Wang, Fan, and Liao, A Survey on Vision Transformer, 2022",
        ],
        workedExample:
            "With six channels and a reduction ratio of two, the squeeze produces six numbers, the first matrix maps them to three, the ReLU clips the negatives, and the second matrix maps back to six scores. A large positive score becomes a gate near one and leaves its channel almost unchanged, while a large negative score becomes a gate near zero and suppresses its channel.",
    },
    id: "squeeze-excitation-network",
    name: "Squeeze-and-Excitation Network",
    category: "ml-ai",
    complexity: { time: "O(c * hidden)", space: "O(c * hidden)" },
    defaultInput: { channels: [0.8, -0.3, 1.2, 0.1, -0.9, 0.5], reduction: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "read the channel values and choose the reduction ratio",
        "for each channel average its spatial values into one descriptor",
        "project the descriptors down with the first weight matrix",
        "apply ReLU to the bottleneck activations",
        "project back up with the second weight matrix",
        "squash each score with the sigmoid into a gate",
        "multiply every channel by its gate",
        "done: report the recalibrated channels",
    ],
};

export default module;
