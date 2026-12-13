/**
 * lime-explanation.ts - LIME Local Surrogate Explanations
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LIME explains a single prediction of a black-box model by fitting a small,
 * interpretable surrogate around that instance. The instance is encoded as a
 * binary presence vector, perturbations of that vector are sampled, the black
 * box is queried on each perturbation, and the samples are weighted by an
 * exponential kernel of their distance from the instance. A weighted ridge
 * regression over the sampled labels then gives one coefficient per feature.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * d^2 + d^3) for S samples in d features
 *   Space: O(S * d) for the sampled masks and labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per feature; during sampling a bar is active when the feature is
 *     present in the current perturbation.
 *   - The final frames show the fitted coefficients, largest magnitude first.
 *   - meta carries every mask, prediction, and weight for an independent fit.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

/** Solve A x = b by Gauss-Jordan elimination with partial pivoting. */
function solveLinearSystem(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a: number[][] = matrix.map((row, r) => {
        const copy = row.slice(0, n);
        while (copy.length < n) {
            copy.push(0);
        }
        copy.push(rhs[r] ?? 0);
        return copy;
    });
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col];
        a[col] = a[pivot] ?? [];
        if (swap) {
            a[pivot] = swap;
        }
        const diag = a[col]?.[col] ?? 0;
        if (Math.abs(diag) < 1e-12) {
            continue;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = (a[row]?.[col] ?? 0) / diag;
            if (factor === 0) {
                continue;
            }
            const target = a[row] ?? [];
            const source = a[col] ?? [];
            for (let k = col; k <= n; k += 1) {
                target[k] = (target[k] ?? 0) - factor * (source[k] ?? 0);
            }
        }
    }
    return Array.from({ length: n }, (_, i) => {
        const diag = a[i]?.[i] ?? 0;
        return Math.abs(diag) < 1e-12 ? 0 : (a[i]?.[n] ?? 0) / diag;
    });
}

/** One bar per feature with the given states. */
function makeBars(values: number[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `f${index}:${value.toFixed(3)}`,
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The LIME generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            instance?: number[];
            modelWeights?: number[];
            modelBias?: number;
            samples?: number;
            sigma?: number;
            seed?: number;
            ridge?: number;
        } | null
    ) ?? {};

    const instance = (
        Array.isArray(task.instance) && task.instance.length > 0
            ? task.instance
            : [0.6, 0.3, 0.8, 0.1]
    )
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value));
    const d = Math.max(1, instance.length);

    const rawWeights = Array.isArray(task.modelWeights) ? task.modelWeights : [1.2, -0.8, 0.5, 1.5];
    const modelWeights = instance.map((_, i) => Number(rawWeights[i] ?? 0));
    const modelBias = Number.isFinite(Number(task.modelBias)) ? Number(task.modelBias) : -0.2;
    const samples = Math.min(200, Math.max(5, Math.floor(Number(task.samples ?? 40)) || 40));
    const sigma = Number.isFinite(Number(task.sigma)) && Number(task.sigma) > 0 ? Number(task.sigma) : 1;
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const ridge = Number.isFinite(Number(task.ridge)) && Number(task.ridge) > 0 ? Number(task.ridge) : 0.01;
    const rng = makeRng(seed);

    yield {
        stepNumber: 0,
        entities: makeBars(instance, instance.map(() => "idle" as EntityState)),
        edges: [],
        description: `Explaining one prediction over ${d} features with ${samples} perturbations, kernel width ${sigma}, ridge ${ridge}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "init", d, samples, sigma, seed, ridge },
    };
    let step = 1;

    const masks: number[][] = [];
    const predictions: number[] = [];
    const sampleWeights: number[] = [];
    const design: number[][] = [];

    for (let s = 0; s < samples; s += 1) {
        const mask: number[] = instance.map(() => (rng() < 0.5 ? 1 : 0));
        const perturbed = instance.map((value, i) => (mask[i] === 1 ? value : 0));
        const score =
            perturbed.reduce((sum, value, i) => sum + value * (modelWeights[i] ?? 0), 0) + modelBias;
        const prediction = sigmoid(score);
        const distanceSquared = mask.reduce((sum, bit) => sum + (bit === 0 ? 1 : 0), 0);
        const weight = Math.exp(-distanceSquared / (sigma * sigma));
        masks.push(mask);
        predictions.push(prediction);
        sampleWeights.push(weight);
        design.push([1, ...mask]);

        yield {
            stepNumber: step,
            entities: makeBars(
                instance,
                mask.map((bit) => (bit === 1 ? "active" : "unvisited") as EntityState),
            ),
            edges: [],
            description: `Perturbation ${s + 1}: mask [${mask.join(", ")}], black-box score ${prediction.toFixed(4)}, kernel weight ${weight.toFixed(4)}.`,
            codeLineNumber: s === 0 ? 1 : 2,
            layout: "array",
            meta: { phase: "sample", sample: s, prediction, weight, distanceSquared },
        };
        step += 1;
    }

    const dim = d + 1;
    const normal: number[][] = Array.from({ length: dim }, () => Array<number>(dim).fill(0));
    const rhs: number[] = Array<number>(dim).fill(0);
    for (let s = 0; s < samples; s += 1) {
        const row = design[s] ?? [];
        const weight = sampleWeights[s] ?? 0;
        const target = predictions[s] ?? 0;
        for (let j = 0; j < dim; j += 1) {
            rhs[j] = (rhs[j] ?? 0) + weight * (row[j] ?? 0) * target;
            for (let k = 0; k < dim; k += 1) {
                normal[j]![k] = (normal[j]?.[k] ?? 0) + weight * (row[j] ?? 0) * (row[k] ?? 0);
            }
        }
    }
    for (let j = 0; j < dim; j += 1) {
        normal[j]![j] = (normal[j]?.[j] ?? 0) + ridge;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            instance,
            instance.map(() => "comparing" as EntityState),
        ),
        edges: [],
        description: `Accumulated the weighted design matrix (${dim} by ${dim}) and target vector over ${samples} perturbations.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { phase: "accumulate", d, samples, sigma, seed, ridge },
    };
    step += 1;

    const coefficients = solveLinearSystem(normal, rhs);
    const featureCoefficients = coefficients.slice(1);

    yield {
        stepNumber: step,
        entities: makeBars(featureCoefficients, instance.map(() => "visited" as EntityState)),
        edges: [],
        description: `Solved the weighted ridge system: intercept ${(coefficients[0] ?? 0).toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { phase: "solve", intercept: coefficients[0] ?? 0, d },
    };
    step += 1;

    const ranking = featureCoefficients
        .map((value, index) => ({ index, value }))
        .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const top = new Set(ranking.slice(0, Math.min(2, ranking.length)).map((item) => item.index));

    yield {
        stepNumber: step,
        entities: makeBars(
            featureCoefficients,
            instance.map((_, i) => (top.has(i) ? "sorted" : "idle") as EntityState),
        ),
        edges: [],
        description: `Ranked features by absolute coefficient: ${ranking.map((item) => `f${item.index} (${item.value.toFixed(3)})`).join(", ")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { phase: "rank", ranking: ranking.map((item) => item.index) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(featureCoefficients, instance.map(() => "sorted" as EntityState)),
        edges: [],
        description: `Local explanation complete: ${d} feature coefficients around the instance.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            phase: "done",
            d,
            samples,
            sigma,
            seed,
            ridge,
            instance,
            coefficients: featureCoefficients,
            intercept: coefficients[0] ?? 0,
            masksFlat: masks.flat(),
            predictions,
            weights: sampleWeights,
        },
    };
}

/** The LIME module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A complex model is hard to read, but near one instance it can be approximated by a simple linear model. LIME creates nearby points by switching features on and off, asks the black box for its answer at each point, and gives closer points more influence. The coefficients of the resulting weighted regression say how much each feature pushed the prediction up or down locally.",
        invariants: [
            "Every sampled perturbation keeps the same feature count, only presence changes.",
            "A sample's kernel weight decreases as its Hamming distance from the instance grows.",
            "The surrogate is fitted by weighted least squares with a small ridge penalty.",
        ],
        correctness:
            "For a fixed set of samples, the weighted ridge objective is strictly convex when the penalty is positive, so it has a unique minimizer given by the normal equations (X^T W X + lambda I) beta = X^T W y. Solving those equations yields the coefficients that best explain the black-box labels in the weighted neighborhood. The kernel concentrates weight near the instance, so the surrogate is a local, not global, description.",
        complexityRationale:
            "Forming the normal equations touches each of the S samples against the d+1 columns, which costs O(S d^2), and solving the (d+1) by (d+1) system costs O(d^3). Storing the masks and labels is O(S d).",
        uses: [
            "Explaining an individual credit or fraud decision",
            "Debugging a text or tabular classifier feature by feature",
            "Communicating model behavior to domain experts",
        ],
        references: [
            "Ribeiro, Singh, and Guestrin, Why Should I Trust You? Explaining the Predictions of Any Classifier, 2016",
            "Molnar, Interpretable Machine Learning, Chapter 9",
        ],
        workedExample:
            "For a four-feature instance and a logistic black box, forty binary masks are drawn. A mask that keeps three features has squared distance three from the instance, so with sigma one its weight is exp(-3) about 0.05, while the all-ones mask gets weight one. Fitting the weighted ridge regression over the recorded predictions gives the four local coefficients shown in the final frame.",
    },
    id: "lime-explanation",
    name: "LIME Explanation",
    category: "ml-ai",
    complexity: { time: "O(S * d^2 + d^3)", space: "O(S * d)" },
    defaultInput: {
        instance: [0.6, 0.3, 0.8, 0.1],
        modelWeights: [1.2, -0.8, 0.5, 1.5],
        modelBias: -0.2,
        samples: 40,
        sigma: 1,
        seed: 7,
        ridge: 0.01,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the instance's binary feature presence",
        "for each sampled perturbation",
        "draw a mask, query the black box, and weight by the kernel",
        "accumulate the weighted normal equations",
        "solve the ridge system for the surrogate coefficients",
        "sort the features by absolute coefficient",
        "done: report the local explanation",
    ],
};

export default module;
