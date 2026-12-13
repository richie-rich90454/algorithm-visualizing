/**
 * mmd-two-sample-test.ts - Maximum Mean Discrepancy Two-Sample Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The maximum mean discrepancy measures how far apart two samples are by
 * comparing their mean embeddings in a reproducing kernel Hilbert space. With
 * a Gaussian kernel the squared statistic is the mean within-sample kernel
 * similarity minus the mean cross-sample similarity. A permutation test
 * shuffles the group labels to calibrate the statistic, giving a p-value that
 * needs no distributional assumption.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B * (n + m)^2) for B permutations of pooled size n + m
 *   Space: O((n + m)^2) for the kernel matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars hold the pooled observations, then the permutation statistics.
 *   - A permutation bar is highlighted when it reaches the observed value.
 *   - meta carries every shuffled label vector for independent verification.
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

const kernel = (a: number, b: number, sigma: number): number =>
    Math.exp(-((a - b) ** 2) / (2 * sigma * sigma));

/** Squared MMD for a pooled sample and a 0/1 group label per point. */
function mmdSquared(pool: number[], labels: number[], sigma: number): number {
    let nA = 0;
    let nB = 0;
    let sumAA = 0;
    let sumBB = 0;
    let sumAB = 0;
    for (let i = 0; i < pool.length; i += 1) {
        const li = labels[i] ?? 0;
        if (li === 0) {
            nA += 1;
        } else {
            nB += 1;
        }
        for (let j = 0; j < pool.length; j += 1) {
            const lj = labels[j] ?? 0;
            const value = kernel(pool[i] ?? 0, pool[j] ?? 0, sigma);
            if (li === 0 && lj === 0) {
                sumAA += value;
            } else if (li === 1 && lj === 1) {
                sumBB += value;
            } else {
                sumAB += value;
            }
        }
    }
    if (nA === 0 || nB === 0) {
        return 0;
    }
    return sumAA / (nA * nA) + sumBB / (nB * nB) - sumAB / (nA * nB);
}

function pointBars(pool: number[], labels: number[]): VisualEntity[] {
    return pool.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value.toFixed(2)}`,
        value,
        state: (labels[index] === 0 ? "sorted" : "comparing") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, group: labels[index] ?? 0 },
    }));
}

function statisticBars(values: number[], observed: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value.toFixed(4)}`,
        value,
        state: (value >= observed ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value, exceeds: value >= observed },
    }));
}

/** The MMD permutation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            x?: number[];
            y?: number[];
            bandwidth?: number;
            permutations?: number;
            seed?: number;
        } | null
    ) ?? {};

    const xs = (Array.isArray(task.x) ? task.x : [0.2, 0.5, 0.1, 0.7, 0.4]).map((value) => Number(value));
    const ys = (Array.isArray(task.y) ? task.y : [1.6, 1.9, 1.4, 2.1, 1.7, 1.5]).map((value) => Number(value));
    const sigma =
        Number.isFinite(Number(task.bandwidth)) && Number(task.bandwidth) > 0
            ? Number(task.bandwidth)
            : 0.8;
    const permutations = Math.min(500, Math.max(1, Math.floor(Number(task.permutations ?? 100)) || 100));
    const seed = Math.floor(Number(task.seed ?? 13)) || 13;
    const rng = makeRng(seed);

    const pool = [...xs, ...ys];
    const labels = [...xs.map(() => 0), ...ys.map(() => 1)];
    const nA = xs.length;
    const nB = ys.length;

    yield {
        stepNumber: 0,
        entities: pointBars(pool, labels),
        edges: [],
        description: `Two samples of ${nA} and ${nB} points with Gaussian bandwidth ${sigma}; ${permutations} permutations.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "init", nA, nB, sigma, permutations, seed },
    };
    let step = 1;

    let kernelSum = 0;
    for (let i = 0; i < pool.length; i += 1) {
        for (let j = 0; j < pool.length; j += 1) {
            kernelSum += kernel(pool[i] ?? 0, pool[j] ?? 0, sigma);
        }
    }
    yield {
        stepNumber: step,
        entities: pointBars(pool, labels),
        edges: [],
        description: `Kernel matrix on ${pool.length} pooled points has mean entry ${(kernelSum / (pool.length * pool.length)).toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { phase: "kernel", meanKernel: kernelSum / (pool.length * pool.length) },
    };
    step += 1;

    const observed = mmdSquared(pool, labels, sigma);
    yield {
        stepNumber: step,
        entities: pointBars(pool, labels),
        edges: [],
        description: `Observed MMD squared is ${observed.toFixed(5)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { phase: "observed", mmd2: observed },
    };
    step += 1;

    const shuffledLabels = [...labels];
    const stats: number[] = [];
    const labelsHistory: number[] = [];
    let exceed = 0;
    for (let p = 0; p < permutations; p += 1) {
        for (let i = shuffledLabels.length - 1; i > 0; i -= 1) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = shuffledLabels[i] ?? 0;
            shuffledLabels[i] = shuffledLabels[j] ?? 0;
            shuffledLabels[j] = tmp;
        }
        labelsHistory.push(...shuffledLabels);
        const value = mmdSquared(pool, shuffledLabels, sigma);
        stats.push(value);
        if (value >= observed) {
            exceed += 1;
        }
        yield {
            stepNumber: step,
            entities: statisticBars(stats, observed),
            edges: [],
            description: `Permutation ${p + 1}: MMD squared ${value.toFixed(5)}; ${exceed} at or above the observed value.`,
            codeLineNumber: p === 0 ? 3 : 4,
            layout: "array",
            meta: { phase: "permutation", permutation: p, value, exceed },
        };
        step += 1;
    }

    const pValue = (1 + exceed) / (1 + permutations);
    yield {
        stepNumber: step,
        entities: statisticBars(stats, observed),
        edges: [],
        description: `Permutation p-value is (${exceed} + 1) / (${permutations} + 1) = ${pValue.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { phase: "p-value", pValue, exceed },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: statisticBars(stats, observed),
        edges: [],
        description: `Done: MMD squared ${observed.toFixed(5)} with p-value ${pValue.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            phase: "done",
            mmd2: observed,
            pValue,
            exceed,
            permutations,
            sigma,
            seed,
            nA,
            nB,
            poolValues: pool,
            groupLabels: labels,
            permutationLabelsFlat: labelsHistory,
        },
    };
}

/** The MMD two-sample test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If two samples come from the same distribution, their average kernel similarity to other points should look the same. MMD compares the average similarity inside each sample with the average similarity across samples. To know whether the difference is large, shuffle which points belong to which group many times and see how often chance does as well.",
        invariants: [
            "Every permutation keeps the two group sizes fixed.",
            "The squared MMD is a sum of within-group means minus a cross-group mean.",
            "The p-value is never smaller than one over the number of permutations plus one.",
        ],
        correctness:
            "For a characteristic kernel, the population MMD is zero exactly when the two distributions coincide. The estimator is a V-statistic whose permutation distribution is exchangeable under the null, so the rank of the observed statistic among the permuted statistics is uniform and the permutation p-value is valid. Using B permutations gives a granularity of 1 over B plus 1.",
        complexityRationale:
            "One MMD evaluation builds the (n + m) by (n + m) kernel matrix, which is O((n + m)^2). Repeating it for B permutations gives O(B (n + m)^2) time, and storing the matrix and the shuffled labels takes O((n + m)^2) space.",
        uses: [
            "Detecting distribution shift between training and deployment data",
            "Testing whether two generative models produce different samples",
            "Comparing biological or sensor populations without parametric assumptions",
        ],
        references: [
            "Gretton, Borgwardt, Rasch, Scholkopf, and Smola, A Kernel Two-Sample Test, 2012",
            "Gretton, Fukumizu, and Sriperumbudur, Kernel Embeddings of Distributions, 2012",
        ],
        workedExample:
            "The default samples sit at different locations, so the within-group kernel similarity is high and the cross-group similarity is low. The observed MMD squared is well above almost every shuffled labeling, which yields a small p-value.",
    },
    id: "mmd-two-sample-test",
    name: "MMD Two-Sample Test",
    category: "statistics-probability",
    complexity: { time: "O(B * (n + m)^2)", space: "O((n + m)^2)" },
    defaultInput: {
        x: [0.2, 0.5, 0.1, 0.7, 0.4],
        y: [1.6, 1.9, 1.4, 2.1, 1.7, 1.5],
        bandwidth: 0.8,
        permutations: 100,
        seed: 13,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the two samples and the kernel bandwidth",
        "compute the kernel matrix on the pooled sample",
        "form the observed MMD squared as mean within minus mean across",
        "for each permutation shuffle the group labels",
        "recompute MMD squared and count how many exceed the observed value",
        "set the p-value to the count plus one over permutations plus one",
        "done: report the statistic and the permutation p-value",
    ],
};

export default module;
