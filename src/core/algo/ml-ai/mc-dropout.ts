/**
 * mc-dropout.ts - Monte Carlo Dropout Predictive Uncertainty
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Dropout is normally switched off at inference time. Monte Carlo dropout
 * leaves it on and runs many stochastic forward passes, each with a fresh
 * Bernoulli mask over the hidden units. The spread of the resulting outputs
 * estimates predictive uncertainty, while their average estimates the
 * prediction. Keeping the surviving units scaled by 1 / (1 - p) keeps the
 * average output unbiased.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * h * e) for T passes over h hidden units and e inputs
 *   Space: O(T) for the recorded pass outputs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per hidden unit shows its scaled activation for the pass.
 *   - Dropped units are marked as errors, kept units as active.
 *   - Meta records the pass output and the running mean and variance.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Small deterministic PRNG so every run with a seed replays identically. */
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

/** Bars for the hidden layer, colored by whether each unit survived. */
function makeHidden(activations: number[], mask: number[], current: boolean): VisualEntity[] {
    return activations.map((value, index) => {
        const kept = (mask[index] ?? 1) > 0;
        const state: EntityState = kept ? (current ? "active" : "idle") : "error";
        return {
            id: `hidden-${index}`,
            type: "bar",
            label: `h${index}=${value.toFixed(3)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, mask: mask[index] ?? 1, kept },
        };
    });
}

/** The Monte Carlo dropout generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            x?: number[];
            hiddenWeights?: number[][];
            hiddenBias?: number[];
            outputWeights?: number[];
            outputBias?: number;
            dropoutRate?: number;
            samples?: number;
            seed?: number;
        } | null
    ) ?? {};
    const x = Array.isArray(task.x) ? task.x.map(Number) : [0.5, -0.3];
    const hiddenWeights = Array.isArray(task.hiddenWeights)
        ? task.hiddenWeights
        : [
              [0.6, -0.4],
              [-0.3, 0.8],
              [0.5, 0.5],
              [-0.2, 0.9],
          ];
    const hiddenBias = Array.isArray(task.hiddenBias) ? task.hiddenBias : [0.1, -0.1, 0.05, 0];
    const outputWeights = Array.isArray(task.outputWeights) ? task.outputWeights : [0.7, -0.5, 0.4, 0.6];
    const outputBias = typeof task.outputBias === "number" ? task.outputBias : 0.05;
    const dropoutRate = typeof task.dropoutRate === "number" ? Math.min(0.95, Math.max(0, task.dropoutRate)) : 0.25;
    const samples = typeof task.samples === "number" ? Math.max(1, Math.floor(task.samples)) : 6;
    const seed = typeof task.seed === "number" ? task.seed : 7;
    const keep = 1 - dropoutRate;
    const hidden = hiddenWeights.length;
    const random = mulberry32(seed);

    const preActivation: number[] = Array.from({ length: hidden }, (_unused, unit) => {
        const row = hiddenWeights[unit] ?? [];
        let total = hiddenBias[unit] ?? 0;
        for (let i = 0; i < x.length; i += 1) {
            total += (row[i] ?? 0) * (x[i] ?? 0);
        }
        return total;
    });

    let mean = 0;
    let m2 = 0;
    let count = 0;
    const outputs: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeHidden(preActivation, preActivation.map(() => 1), false),
        edges: [],
        description: `Keep probability q = ${keep.toFixed(2)}; run ${samples} stochastic forward passes.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { keep, dropoutRate, samples, hidden, preActivation: [...preActivation] },
    };
    step += 1;

    for (let pass = 1; pass <= samples; pass += 1) {
        yield {
            stepNumber: step,
            entities: makeHidden(preActivation, preActivation.map(() => 1), false),
            edges: [],
            description: `Pass ${pass} of ${samples}: begin a fresh dropout mask.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { pass, keep, samples, mean, variance: count > 1 ? m2 / (count - 1) : 0 },
        };
        step += 1;

        const mask: number[] = Array.from({ length: hidden }, () => (random() < keep ? 1 : 0));
        yield {
            stepNumber: step,
            entities: makeHidden(preActivation, mask, false),
            edges: [],
            description: `Drew mask [${mask.join(", ")}] with keep probability ${keep.toFixed(2)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { pass, keep, mask: [...mask] },
        };
        step += 1;

        const activations = preActivation.map((value, unit) => {
            const scaled = Math.max(0, value) * (mask[unit] ?? 0);
            return keep > 0 ? scaled / keep : scaled;
        });
        yield {
            stepNumber: step,
            entities: makeHidden(activations, mask, true),
            edges: [],
            description: `Hidden activations after ReLU and 1/q scaling: [${activations.map((v) => v.toFixed(3)).join(", ")}].`,
            codeLineNumber: 3,
            layout: "array",
            meta: { pass, keep, activations: [...activations] },
        };
        step += 1;

        let output = outputBias;
        for (let unit = 0; unit < hidden; unit += 1) {
            output += (outputWeights[unit] ?? 0) * (activations[unit] ?? 0);
        }
        outputs.push(output);
        yield {
            stepNumber: step,
            entities: makeHidden(activations, mask, true),
            edges: [],
            description: `Pass ${pass} output: ${output.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { pass, output, outputs: [...outputs] },
        };
        step += 1;

        count += 1;
        const delta = output - mean;
        mean += delta / count;
        m2 += delta * (output - mean);
        const variance = count > 1 ? m2 / (count - 1) : 0;
        yield {
            stepNumber: step,
            entities: makeHidden(activations, mask, false),
            edges: [],
            description: `Running mean ${mean.toFixed(4)}, running variance ${variance.toFixed(5)} over ${count} passes.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { pass, count, mean, variance, outputs: [...outputs] },
        };
        step += 1;
    }

    const variance = count > 1 ? m2 / (count - 1) : 0;
    yield {
        stepNumber: step,
        entities: makeHidden(preActivation, preActivation.map(() => 0), false),
        edges: [],
        description: `Done: predictive mean ${mean.toFixed(4)} and standard deviation ${Math.sqrt(variance).toFixed(4)} from ${count} passes.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { count, mean, variance, std: Math.sqrt(variance), outputs: [...outputs], done: true },
    };
}

/** The Monte Carlo dropout module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A single network gives one answer with no sense of how sure it is. If you leave dropout switched on and run the network many times, each pass uses a different random subset of hidden units, so the answers scatter. Where the scatter is wide the model is uncertain; the average of the passes is the best single prediction.",
        invariants: [
            "Every kept hidden unit is scaled by one over the keep probability.",
            "The running mean equals the arithmetic mean of all recorded pass outputs.",
            "The running variance equals the unbiased sample variance of those outputs.",
        ],
        correctness:
            "Each pass is an ordinary forward evaluation of the masked, rescaled network, and the Welford recurrence maintains the exact running mean and sum of squared deviations of the outputs. Because the mask is Bernoulli with keep probability q and kept units are divided by q, each masked activation has the same expectation as the unmasked one, so the pass outputs are unbiased estimates of the deterministic output and their average concentrates around it as the number of passes grows.",
        complexityRationale:
            "One pass multiplies the h by e hidden weight matrix by the input and then applies h output weights, costing O(h * e). Repeating T times gives O(T * h * e) time. The pass outputs are kept for the running statistics, using O(T) space.",
        uses: [
            "Cheap predictive uncertainty for medical and safety-critical classifiers",
            "Active learning where uncertain examples are labeled first",
            "Out-of-distribution detection without a separate ensemble",
        ],
        references: [
            "Gal and Ghahramani, Dropout as a Bayesian Approximation: Representing Model Uncertainty in Deep Learning, ICML 2016",
            "Welford, Note on a Method for Calculating Corrected Sums of Squares and Products, Technometrics 1962",
        ],
        workedExample:
            "With two inputs, four hidden units, and a dropout rate of 0.25, each pass keeps a random subset of units and scales them by 4/3. One pass might give output 0.31 and the next 0.08; after six passes the running mean might be 0.22 with a standard deviation near 0.11, signaling substantially more uncertainty than a deterministic pass would show.",
    },
    id: "mc-dropout",
    name: "Monte Carlo Dropout",
    category: "ml-ai",
    complexity: { time: "O(T * h * e)", space: "O(T)" },
    defaultInput: {
        x: [0.5, -0.3],
        hiddenWeights: [
            [0.6, -0.4],
            [-0.3, 0.8],
            [0.5, 0.5],
            [-0.2, 0.9],
        ],
        hiddenBias: [0.1, -0.1, 0.05, 0],
        outputWeights: [0.7, -0.5, 0.4, 0.6],
        outputBias: 0.05,
        dropoutRate: 0.25,
        samples: 6,
        seed: 7,
    },
    visualType: "array",
    run,
    pseudocode: [
        "set the keep probability q = 1 - dropout rate p",
        "for each of T stochastic forward passes",
        "draw a Bernoulli keep mask for every hidden unit",
        "compute hidden activations with kept units scaled by 1 / q",
        "compute the network output for this pass",
        "update the running mean and variance of the outputs",
        "done: report the predictive mean and standard deviation",
    ],
};

export default module;
