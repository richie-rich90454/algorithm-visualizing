/**
 * random-network-distillation.ts - Random Network Distillation for Exploration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Random Network Distillation (RND) rewards an agent for visiting states it
 * cannot yet predict. A target network is initialized randomly and frozen; a
 * predictor network with the same shape is trained to reproduce the target's
 * output on visited states. The squared prediction error is the intrinsic
 * reward, so novel states score high and familiar states score low as the
 * predictor catches up.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E n h d) for E epochs over n states with hidden width h
 *   Space: O(h d + o h) for the two small networks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per state shows its intrinsic reward; the last bar is the mean.
 *   - The highest-scoring state is yellow, and the mean bar turns green.
 *   - meta carries both weight vectors so the forward pass can be rechecked.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Vector = number[];

interface Network {
    w1: number[][];
    b1: number[];
    w2: number[][];
    b2: number[];
}

/** Small deterministic 32-bit generator (mulberry32). */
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

/** Random two-layer tanh network with scaled uniform weights. */
function initNetwork(
    rng: () => number,
    inputDim: number,
    hidden: number,
    outputDim: number,
): Network {
    const weight = () => (rng() * 2 - 1) * 0.8;
    return {
        w1: Array.from({ length: hidden }, () => Array.from({ length: inputDim }, weight)),
        b1: Array.from({ length: hidden }, weight),
        w2: Array.from({ length: outputDim }, () => Array.from({ length: hidden }, weight)),
        b2: Array.from({ length: outputDim }, weight),
    };
}

/** Forward pass returning the hidden activations and the output. */
function forward(net: Network, x: Vector): { hidden: Vector; output: Vector } {
    const hidden = net.w1.map((row, i) => {
        let sum = net.b1[i] ?? 0;
        for (let j = 0; j < row.length; j += 1) {
            sum += (row[j] ?? 0) * (x[j] ?? 0);
        }
        return Math.tanh(sum);
    });
    const output = net.w2.map((row, k) => {
        let sum = net.b2[k] ?? 0;
        for (let i = 0; i < row.length; i += 1) {
            sum += (row[i] ?? 0) * (hidden[i] ?? 0);
        }
        return sum;
    });
    return { hidden, output };
}

/** Flatten a network into a stable numeric vector for the frame metadata. */
function flatten(net: Network): number[] {
    return [...net.w1.flat(), ...net.b1, ...net.w2.flat(), ...net.b2];
}

/** One gradient-descent epoch of the predictor against the frozen targets. */
function trainEpoch(
    predictor: Network,
    states: Vector[],
    targets: Vector[],
    learningRate: number,
): void {
    const n = states.length;
    if (n === 0) {
        return;
    }
    const gradW1 = predictor.w1.map((row) => row.map(() => 0));
    const gradB1 = predictor.b1.map(() => 0);
    const gradW2 = predictor.w2.map((row) => row.map(() => 0));
    const gradB2 = predictor.b2.map(() => 0);
    for (let s = 0; s < n; s += 1) {
        const x = states[s] ?? [];
        const target = targets[s] ?? [];
        const { hidden, output } = forward(predictor, x);
        const dOutput = output.map((value, k) => (2 * (value - (target[k] ?? 0))) / n);
        for (let k = 0; k < predictor.w2.length; k += 1) {
            gradB2[k] = (gradB2[k] ?? 0) + (dOutput[k] ?? 0);
            for (let i = 0; i < hidden.length; i += 1) {
                gradW2[k]![i] = (gradW2[k]![i] ?? 0) + (dOutput[k] ?? 0) * (hidden[i] ?? 0);
            }
        }
        const dHidden = hidden.map((value, i) => {
            let sum = 0;
            for (let k = 0; k < predictor.w2.length; k += 1) {
                sum += (dOutput[k] ?? 0) * (predictor.w2[k]?.[i] ?? 0);
            }
            return sum * (1 - value * value);
        });
        for (let i = 0; i < predictor.w1.length; i += 1) {
            gradB1[i] = (gradB1[i] ?? 0) + (dHidden[i] ?? 0);
            for (let j = 0; j < x.length; j += 1) {
                gradW1[i]![j] = (gradW1[i]![j] ?? 0) + (dHidden[i] ?? 0) * (x[j] ?? 0);
            }
        }
    }
    for (let i = 0; i < predictor.w1.length; i += 1) {
        for (let j = 0; j < predictor.w1[i]!.length; j += 1) {
            predictor.w1[i]![j] = (predictor.w1[i]![j] ?? 0) - learningRate * (gradW1[i]?.[j] ?? 0);
        }
        predictor.b1[i] = (predictor.b1[i] ?? 0) - learningRate * (gradB1[i] ?? 0);
    }
    for (let k = 0; k < predictor.w2.length; k += 1) {
        for (let i = 0; i < predictor.w2[k]!.length; i += 1) {
            predictor.w2[k]![i] = (predictor.w2[k]![i] ?? 0) - learningRate * (gradW2[k]?.[i] ?? 0);
        }
        predictor.b2[k] = (predictor.b2[k] ?? 0) - learningRate * (gradB2[k] ?? 0);
    }
}

/** Intrinsic rewards for every state, the squared error to the target output. */
function rewardsOf(predictor: Network, targets: Vector[], states: Vector[]): number[] {
    return states.map((state, index) => {
        const { output } = forward(predictor, state);
        const target = targets[index] ?? [];
        let error = 0;
        for (let k = 0; k < output.length; k += 1) {
            const difference = (output[k] ?? 0) - (target[k] ?? 0);
            error += difference * difference;
        }
        return error;
    });
}

/** Reward bars plus a trailing mean bar. */
function makeBars(rewards: number[]): VisualEntity[] {
    const max = Math.max(...rewards, 0);
    const bars: VisualEntity[] = rewards.map((value, index) => {
        const state: EntityState = value === max && max > 0 ? "comparing" : "visited";
        return {
            id: `bar-${index}`,
            type: "bar",
            label: `s${index + 1}: ${value.toFixed(3)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
    const mean =
        rewards.length > 0 ? rewards.reduce((sum, value) => sum + value, 0) / rewards.length : 0;
    bars.push({
        id: "bar-mean",
        type: "bar",
        label: `mean: ${mean.toFixed(3)}`,
        value: mean,
        state: "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: rewards.length },
    });
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            states?: Vector[];
            epochs?: number;
            learningRate?: number;
            hidden?: number;
        } | null) ?? {};
    const fallback: Vector[] = [
        [-1, -0.5],
        [0.5, 1],
        [1, -1],
        [-0.5, 0.5],
        [0, 0],
        [1, 1],
    ];
    const states =
        Array.isArray(task.states) && task.states.length > 0
            ? task.states
                  .map((state) =>
                      Array.isArray(state)
                          ? state
                                .map((value) => Number(value))
                                .filter((value) => Number.isFinite(value))
                          : [],
                  )
                  .filter((state) => state.length > 0)
            : fallback;
    const dim = states[0]?.length ?? 2;
    const normalizedStates = states.map((state) =>
        Array.from({ length: dim }, (_unused, index) => Number(state[index] ?? 0)),
    );
    const hidden = Math.max(1, Math.floor(typeof task.hidden === "number" ? task.hidden : 4));
    const epochs = Math.max(1, Math.floor(typeof task.epochs === "number" ? task.epochs : 4));
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.3;

    const target = initNetwork(mulberry32(12345), dim, hidden, 3);
    const predictor = initNetwork(mulberry32(67890), dim, hidden, 3);
    const targets = normalizedStates.map((state) => forward(target, state).output);
    const targetWeights = flatten(target);

    const initialRewards = rewardsOf(predictor, targets, normalizedStates);
    const initialMean =
        initialRewards.length > 0
            ? initialRewards.reduce((sum, value) => sum + value, 0) / initialRewards.length
            : 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(initialRewards),
        edges: [],
        description: `Fixed target network ${hidden} hidden units wide; its weights never change.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            epoch: 0,
            rewards: initialRewards,
            meanReward: initialMean,
            targetWeights,
            predictorWeights: flatten(predictor),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(initialRewards),
        edges: [],
        description: "Predictor network initialized from a different random seed.",
        codeLineNumber: 1,
        layout: "array",
        meta: {
            epoch: 0,
            rewards: initialRewards,
            meanReward: initialMean,
            targetWeights,
            predictorWeights: flatten(predictor),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(initialRewards),
        edges: [],
        description: `Target outputs computed for ${normalizedStates.length} states: ${targets.map((output) => `[${output.map((value) => value.toFixed(2)).join(", ")}]`).join(" ")}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: {
            epoch: 0,
            rewards: initialRewards,
            meanReward: initialMean,
            targetWeights,
            predictorWeights: flatten(predictor),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(initialRewards),
        edges: [],
        description: `Initial intrinsic rewards from squared prediction error; mean ${initialMean.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: {
            epoch: 0,
            rewards: initialRewards,
            meanReward: initialMean,
            targetWeights,
            predictorWeights: flatten(predictor),
        },
    };
    step += 1;

    let rewards = initialRewards;
    let meanReward = initialMean;
    for (let epoch = 1; epoch <= epochs; epoch += 1) {
        const beforeWeights = flatten(predictor);
        trainEpoch(predictor, normalizedStates, targets, learningRate);
        yield {
            stepNumber: step,
            entities: makeBars(rewards),
            edges: [],
            description: `Epoch ${epoch}: predictor updated by gradient descent with learning rate ${learningRate}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { epoch, rewards, meanReward, targetWeights, predictorWeights: beforeWeights },
        };
        step += 1;

        rewards = rewardsOf(predictor, targets, normalizedStates);
        meanReward =
            rewards.length > 0
                ? rewards.reduce((sum, value) => sum + value, 0) / rewards.length
                : 0;
        yield {
            stepNumber: step,
            entities: makeBars(rewards),
            edges: [],
            description: `Epoch ${epoch}: rewards recomputed; mean drops to ${meanReward.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                epoch,
                rewards,
                meanReward,
                targetWeights,
                predictorWeights: flatten(predictor),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(rewards),
        edges: [],
        description: `Done: mean intrinsic reward fell from ${initialMean.toFixed(4)} to ${meanReward.toFixed(4)} after ${epochs} epoch(s).`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            epoch: epochs,
            rewards,
            meanReward,
            initialMean,
            targetWeights,
            predictorWeights: flatten(predictor),
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Curiosity can be measured as surprise. Freeze a random network as a fixed fingerprint of each state, then train a second network to predict that fingerprint. States the predictor has seen many times become easy to reproduce and earn little reward, while new states still produce a large error and therefore a large bonus.",
        invariants: [
            "The target network's weights never change, so its output depends only on the state.",
            "Every intrinsic reward is a sum of squared differences and is therefore nonnegative.",
            "Fitting the predictor better on a state can only lower that state's reward.",
        ],
        correctness:
            "The intrinsic reward at a state is exactly the squared Euclidean distance between the frozen target embedding and the learned predictor embedding. Gradient descent on the mean squared error reduces that distance for the states in the batch, so the average reward weakly decreases after an update with a small enough learning rate. Because the target is fixed and random, two distinct states are unlikely to share an embedding, which keeps the reward a meaningful novelty signal.",
        complexityRationale:
            "Each forward pass through the two-layer network costs O(h d) for the hidden layer plus O(o h) for the output, and each epoch processes n states, giving O(E n h d) time for E epochs. Only the two small weight matrices and the per-state rewards are stored.",
        uses: [
            "Exploration bonuses in hard-exploration reinforcement learning",
            "Novelty detection for state visitation counts",
            "A self-supervised signal that needs no environment reward",
        ],
        references: [
            "Burda, Edwards, Storkey, and Klimov, Exploration by Random Network Distillation, ICLR 2019",
            "Pathak, Agrawal, Efros, and Darrell, Curiosity-driven Exploration by Self-supervised Prediction, ICML 2017",
        ],
        workedExample:
            "With six two-dimensional states, the target and predictor start with unrelated random weights, so every error is large and the mean reward is high. After a few gradient epochs the predictor reproduces the target on all six states, the individual errors shrink, and the mean reward falls sharply.",
    },
    id: "random-network-distillation",
    name: "Random Network Distillation",
    category: "ml-ai",
    complexity: { time: "O(E n h d)", space: "O(h d + o h)" },
    defaultInput: {
        states: [
            [-1, -0.5],
            [0.5, 1],
            [1, -1],
            [-0.5, 0.5],
            [0, 0],
            [1, 1],
        ],
        epochs: 4,
        learningRate: 0.3,
        hidden: 4,
    },
    visualType: "array",
    run,
    pseudocode: [
        "fix a randomly initialized target network and freeze its weights",
        "initialize a predictor network with a different random seed",
        "for each visited state compute the target output",
        "compute the predictor output and the squared error as the intrinsic reward",
        "update the predictor by gradient descent on the observed states",
        "recompute the rewards after the update",
        "done: report the average intrinsic reward before and after",
    ],
};

export default module;
