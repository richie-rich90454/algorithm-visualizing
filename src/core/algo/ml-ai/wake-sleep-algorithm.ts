/**
 * wake-sleep-algorithm.ts - Wake-Sleep Learning for a Helmholtz Machine
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Helmholtz machine has two sets of weights: a recognition network that
 * guesses hidden causes from visible data, and a generative network that
 * guesses data from causes. The wake phase samples hidden states from the
 * recognition net and nudges the generative net toward reconstructing the
 * data. The sleep phase samples hidden states from the prior, dreams a
 * visible pattern from the generative net, and nudges the recognition net
 * toward inferring the causes it actually used. Both updates are local and
 * need no backpropagation through the other network.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * patterns * (V * H))
 *   Space: O(V * H) for the two weight matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Visible units, their reconstructions, and hidden units are drawn as bars.
 *   - Sampled units are active; reconstructed probabilities are comparing.
 *   - meta records the sampled states, probabilities, and weight snapshots.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface WakeSleepInput {
    patterns?: number[][];
    hidden?: number;
    epochs?: number;
    lr?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function sigmoid(x: number): number {
    if (x >= 0) {
        return 1 / (1 + Math.exp(-x));
    }
    const e = Math.exp(x);
    return e / (1 + e);
}

function bernoulli(probability: number, random: () => number): number {
    return random() < probability ? 1 : 0;
}

function makeEntities(
    visible: number[],
    reconstruction: number[],
    hidden: number[],
    phase: string,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    visible.forEach((bit, index) => {
        entities.push({
            id: `v-${index}`,
            type: "bar" as const,
            label: `v${index}=${bit}`,
            value: bit,
            state: (bit ? "active" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { unit: index, kind: "visible", bit, phase },
        });
    });
    reconstruction.forEach((probability, index) => {
        entities.push({
            id: `vhat-${index}`,
            type: "bar" as const,
            label: `v${index}^=${probability.toFixed(2)}`,
            value: probability,
            state: "comparing" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { unit: index, kind: "reconstruction", probability, phase },
        });
    });
    hidden.forEach((bit, index) => {
        entities.push({
            id: `h-${index}`,
            type: "bar" as const,
            label: `h${index}=${bit}`,
            value: bit,
            state: (bit ? "active" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { unit: index, kind: "hidden", bit, phase },
        });
    });
    return entities;
}

/** The wake-sleep generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WakeSleepInput | null) ?? {};
    const patterns = Array.isArray(task.patterns)
        ? task.patterns.filter((row): row is number[] => Array.isArray(row))
        : [
              [1, 0, 1, 0],
              [0, 1, 0, 1],
              [1, 1, 0, 0],
          ];
    const visible = Math.max(1, Math.min(6, patterns[0]?.length ?? 4));
    const hidden = Math.max(1, Math.min(4, typeof task.hidden === "number" ? Math.floor(task.hidden) : 2));
    const epochs = Math.max(1, Math.min(5, typeof task.epochs === "number" ? Math.floor(task.epochs) : 2));
    const lr = typeof task.lr === "number" && task.lr > 0 && task.lr <= 1 ? task.lr : 0.1;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 11;
    const random = mulberry32(seed);

    const recognition: number[][] = Array.from({ length: hidden }, () =>
        Array.from({ length: visible }, () => random() - 0.5),
    );
    const generative: number[][] = Array.from({ length: visible }, () =>
        Array.from({ length: hidden }, () => random() - 0.5),
    );
    const recognitionBias = new Array<number>(hidden).fill(0);
    const generativeBias = new Array<number>(visible).fill(0);

    let step = 0;
    let lastError = 0;
    let errorSum = 0;
    let errorCount = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(new Array(visible).fill(0), new Array(visible).fill(0.5), new Array(hidden).fill(0), "setup"),
        edges: [],
        description: `Initialized a Helmholtz machine with ${visible} visible and ${hidden} hidden units using seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { visible, hidden, epochs, lr, seed },
    };
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(new Array(visible).fill(0), new Array(visible).fill(0.5), new Array(hidden).fill(0), "epoch"),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs}: visiting ${patterns.length} training patterns.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { epoch: epoch + 1, epochs, patterns: patterns.length },
        };
        step += 1;

        for (const pattern of patterns) {
            const visibleState = Array.from({ length: visible }, (_value, index) =>
                pattern[index] ? 1 : 0,
            );

            const hiddenProbability = Array.from({ length: hidden }, (_value, j) => {
                let activation = recognitionBias[j] ?? 0;
                for (let i = 0; i < visible; i += 1) {
                    activation += (recognition[j]?.[i] ?? 0) * (visibleState[i] ?? 0);
                }
                return sigmoid(activation);
            });
            const hiddenState = hiddenProbability.map((probability) => bernoulli(probability, random));
            const reconstruction = Array.from({ length: visible }, (_value, i) => {
                let activation = generativeBias[i] ?? 0;
                for (let j = 0; j < hidden; j += 1) {
                    activation += (generative[i]?.[j] ?? 0) * (hiddenState[j] ?? 0);
                }
                return sigmoid(activation);
            });

            yield {
                stepNumber: step,
                entities: makeEntities(visibleState, reconstruction, hiddenState, "wake-sample"),
                edges: [],
                description: `Wake sample: drew hidden state [${hiddenState.join(", ")}] from the recognition net.`,
                codeLineNumber: 2,
                layout: "array",
                meta: {
                    hiddenProbability: hiddenProbability.map((value) => Number(value.toFixed(6))),
                    hiddenState,
                    reconstruction: reconstruction.map((value) => Number(value.toFixed(6))),
                    visible: visibleState,
                },
            };
            step += 1;

            const generativeBefore = generative.map((row) => row.slice());
            const generativeBiasBefore = generativeBias.slice();
            for (let i = 0; i < visible; i += 1) {
                const error = (visibleState[i] ?? 0) - (reconstruction[i] ?? 0);
                generativeBias[i] = (generativeBias[i] ?? 0) + lr * error;
                for (let j = 0; j < hidden; j += 1) {
                    generative[i]![j] = (generative[i]?.[j] ?? 0) + lr * error * (hiddenState[j] ?? 0);
                }
            }

            yield {
                stepNumber: step,
                entities: makeEntities(visibleState, reconstruction, hiddenState, "wake-update"),
                edges: [],
                description: `Wake update: moved generative weights by ${lr} times the visible error times each hidden unit.`,
                codeLineNumber: 3,
                layout: "array",
                meta: {
                    lr,
                    hiddenState,
                    visible: visibleState,
                    reconstruction: reconstruction.map((value) => Number(value.toFixed(6))),
                    generativeBefore: generativeBefore.map((row) => row.map((value) => Number(value.toFixed(6)))),
                    generativeAfter: generative.map((row) => row.map((value) => Number(value.toFixed(6)))),
                    generativeBiasBefore: generativeBiasBefore.map((value) => Number(value.toFixed(6))),
                    generativeBiasAfter: generativeBias.map((value) => Number(value.toFixed(6))),
                },
            };
            step += 1;

            const hiddenPrior = Array.from({ length: hidden }, () => bernoulli(0.5, random));
            const dreamProbability = Array.from({ length: visible }, (_value, i) => {
                let activation = generativeBias[i] ?? 0;
                for (let j = 0; j < hidden; j += 1) {
                    activation += (generative[i]?.[j] ?? 0) * (hiddenPrior[j] ?? 0);
                }
                return sigmoid(activation);
            });
            const dreamed = dreamProbability.map((probability) => bernoulli(probability, random));
            const hiddenInference = Array.from({ length: hidden }, (_value, j) => {
                let activation = recognitionBias[j] ?? 0;
                for (let i = 0; i < visible; i += 1) {
                    activation += (recognition[j]?.[i] ?? 0) * (dreamed[i] ?? 0);
                }
                return sigmoid(activation);
            });

            const recognitionBefore = recognition.map((row) => row.slice());
            const recognitionBiasBefore = recognitionBias.slice();
            for (let j = 0; j < hidden; j += 1) {
                const error = (hiddenPrior[j] ?? 0) - (hiddenInference[j] ?? 0);
                recognitionBias[j] = (recognitionBias[j] ?? 0) + lr * error;
                for (let i = 0; i < visible; i += 1) {
                    recognition[j]![i] = (recognition[j]?.[i] ?? 0) + lr * error * (dreamed[i] ?? 0);
                }
            }

            yield {
                stepNumber: step,
                entities: makeEntities(dreamed, dreamProbability, hiddenPrior, "sleep"),
                edges: [],
                description: `Sleep phase: dreamed [${dreamed.join(", ")}] from hidden prior [${hiddenPrior.join(", ")}] and updated recognition weights.`,
                codeLineNumber: 4,
                layout: "array",
                meta: {
                    lr,
                    hiddenPrior,
                    dreamed,
                    dreamProbability: dreamProbability.map((value) => Number(value.toFixed(6))),
                    hiddenInference: hiddenInference.map((value) => Number(value.toFixed(6))),
                    recognitionBefore: recognitionBefore.map((row) => row.map((value) => Number(value.toFixed(6)))),
                    recognitionAfter: recognition.map((row) => row.map((value) => Number(value.toFixed(6)))),
                    recognitionBiasBefore: recognitionBiasBefore.map((value) => Number(value.toFixed(6))),
                    recognitionBiasAfter: recognitionBias.map((value) => Number(value.toFixed(6))),
                },
            };
            step += 1;

            lastError = visibleState.reduce<number>(
                (acc, bit, i) => acc + (bit - (reconstruction[i] ?? 0)) ** 2,
                0,
            ) / visible;
            errorSum += lastError;
            errorCount += 1;

            yield {
                stepNumber: step,
                entities: makeEntities(visibleState, reconstruction, hiddenState, "error"),
                edges: [],
                description: `Reconstruction error for this pattern: ${lastError.toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { reconstructionError: lastError },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeEntities(new Array(visible).fill(0), new Array(visible).fill(0.5), new Array(hidden).fill(0), "done"),
        edges: [],
        description: `Finished ${epochs} epochs; average reconstruction error ${(errorCount > 0 ? errorSum / errorCount : 0).toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { epochs, averageError: errorCount > 0 ? errorSum / errorCount : 0, lr, seed },
    };
}

/** The wake-sleep module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two networks each solve the other's inverse problem. Waking, the recognition net guesses the hidden causes of real data and the generative net learns to reproduce that data from the guess. Sleeping, the generative net produces fantasies from prior causes and the recognition net learns to recover those causes from the fantasy. Alternating the two phases lets each network improve using only local signals.",
        invariants: [
            "Recognition weights are updated only during sleep and generative weights only during wake.",
            "Every sampled unit is binary and every reconstruction probability lies between zero and one.",
            "Each weight change equals the learning rate times an error times a presynaptic activity.",
        ],
        correctness:
            "The wake update follows the gradient of the reconstruction log-likelihood with the sampled hidden state held fixed, because the derivative of the Bernoulli log-likelihood with a sigmoid output is exactly the visible error. The sleep update follows the same argument with the roles reversed: the target is the hidden state sampled from the prior and the input is the dreamed visible vector. Hence each phase performs stochastic gradient ascent on one direction of the Helmholtz free energy, and alternating them reduces the variational bound on average.",
        complexityRationale:
            "Every visible-hidden pair is touched once for each sampling, reconstruction, and update, so a pattern costs O(V * H). Repeating over epochs and patterns gives the stated bound, and only the two weight matrices and their biases are retained.",
        uses: [
            "Unsupervised learning of latent representations without backpropagation",
            "A historical bridge between Boltzmann machines and variational autoencoders",
            "Models of how cortex might alternate inference and generation",
        ],
        references: [
            "Hinton, Dayan, Frey, and Neal, The Wake-Sleep Algorithm for Unsupervised Neural Networks, Science 1995",
            "Dayan, Hinton, Neal, and Zemel, The Helmholtz Machine, Neural Computation 1995",
        ],
        workedExample:
            "With four visible units, two hidden units, and a pattern such as 1 0 1 0, the recognition net computes two hidden probabilities. After sampling them, the generative net predicts each visible bit. If it predicts 0.8 for a bit that is 1, both the bias and the weights into the active hidden units increase, making that reconstruction more likely next time.",
    },
    id: "wake-sleep-algorithm",
    name: "Wake-Sleep Algorithm",
    category: "ml-ai",
    complexity: { time: "O(epochs * patterns * V * H)", space: "O(V * H)" },
    defaultInput: {
        patterns: [
            [1, 0, 1, 0],
            [0, 1, 0, 1],
            [1, 1, 0, 0],
        ],
        hidden: 2,
        epochs: 2,
        lr: 0.1,
        seed: 11,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize recognition weights R and generative weights G",
        "for each pattern and each epoch",
        "wake: sample hidden h from Q(h|v)",
        "update G so it reconstructs v from h",
        "sleep: sample h from the prior, sample v' from P(v|h), and update R to infer h from v'",
        "record the reconstruction error",
        "done: report final weights and average error",
    ],
};

export default module;
