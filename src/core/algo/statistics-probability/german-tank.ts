/**
 * german-tank.ts - The German Tank Problem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Suppose captured tanks carry consecutive serial numbers 1 through N and you
 * observe k of them. The largest observed serial m is a sufficient statistic
 * for N. Because E[m] = k(N+1)/(k+1), the unbiased estimate is
 * m(1 + 1/k) - 1. A second estimate from twice the sample mean minus one is
 * easier to explain but noisier. The module draws a sample and tracks both
 * estimates as the serial numbers arrive.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(population) to shuffle plus O(k) to scan the sample
 *   Space: O(population) for the pool (frames keep the sample)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the serial numbers seen so far and then the two estimates
 *     beside the true population size.
 *   - meta carries the running maximum, the sample mean, and both estimates.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface TankInput {
    population?: number;
    sampleSize?: number;
    seed?: number;
}

function makeRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return (s + 0.5) / 4294967296;
    };
}

function bars(values: number[], labels: string[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${labels[index] ?? "value"} ${value.toFixed(2)}`,
        value,
        state: index === values.length - 1 ? ("highlight" as const) : ("visited" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TankInput | null) ?? {};
    const population = Math.max(10, Math.min(2000, Math.floor(Number(task.population ?? 200)) || 200));
    const sampleSize = Math.max(2, Math.min(30, Math.floor(Number(task.sampleSize ?? 8)) || 8, population));
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 7)) || 7);
    const rng = makeRng(seed);

    const pool = Array.from({ length: population }, (_value, i) => i + 1);
    for (let i = 0; i < sampleSize; i += 1) {
        const j = i + Math.floor(rng() * (population - i));
        const tmp = pool[i]!;
        pool[i] = pool[j]!;
        pool[j] = tmp;
    }
    const sample = pool.slice(0, sampleSize);

    let step = 0;
    yield {
        stepNumber: step,
        entities: bars([sampleSize], ["sample size"]),
        edges: [],
        description: `Prepared to observe ${sampleSize} serial numbers drawn without replacement from a population of ${population}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { sample: [], max: 0, k: 0, trueN: population, estimate: 0, meanEstimate: 0, mean: 0 },
    };
    step += 1;

    let max = 0;
    let sum = 0;
    for (let i = 0; i < sampleSize; i += 1) {
        const serial = sample[i] ?? 0;
        max = Math.max(max, serial);
        sum += serial;
        const seen = sample.slice(0, i + 1);
        yield {
            stepNumber: step,
            entities: bars(seen, seen.map((_value, index) => `serial ${index + 1}`)),
            edges: [],
            description: `Observed serial ${serial}; the largest so far is ${max}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { sample: seen, max, k: i + 1, trueN: population, mean: sum / (i + 1) },
        };
        step += 1;
    }

    const k = sampleSize;
    const estimate = max * (1 + 1 / k) - 1;
    yield {
        stepNumber: step,
        entities: bars([max, estimate], ["maximum m", "MVUE"]),
        edges: [],
        description: `Maximum estimator: m(1 + 1/k) - 1 = ${max} times ${(1 + 1 / k).toFixed(4)} minus 1 = ${estimate.toFixed(2)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { sample, max, k, trueN: population, estimate, mean: sum / k },
    };
    step += 1;

    const mean = sum / k;
    const meanEstimate = 2 * mean - 1;
    yield {
        stepNumber: step,
        entities: bars([mean, meanEstimate], ["sample mean", "moment estimate"]),
        edges: [],
        description: `Moment estimator: twice the sample mean ${mean.toFixed(2)} minus 1 = ${meanEstimate.toFixed(2)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { sample, max, k, trueN: population, estimate, mean, meanEstimate },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([estimate, meanEstimate, population], ["MVUE", "moment", "true N"]),
        edges: [],
        description: `Compared with the true population ${population}: maximum-based error ${(estimate - population).toFixed(2)}, moment-based error ${(meanEstimate - population).toFixed(2)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: {
            sample,
            max,
            k,
            trueN: population,
            estimate,
            mean,
            meanEstimate,
            estimateError: estimate - population,
            momentError: meanEstimate - population,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([estimate, meanEstimate], ["MVUE", "moment"]),
        edges: [],
        description: `Done: the maximum-based estimate is ${estimate.toFixed(2)} and the moment estimate is ${meanEstimate.toFixed(2)} for a true population of ${population}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { sample, max, k, trueN: population, estimate, mean, meanEstimate },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If you see tanks numbered up to 200, the population is at least 200, and probably not enormously larger, because a sample from a much larger population would rarely reach 200. The gaps between observed numbers tell you how much of the range you are missing. The maximum is the key statistic: its expected value grows linearly with the population size, so inverting that expectation gives an unbiased estimate.",
        invariants: [
            "The estimate is always at least the largest observed serial number.",
            "The sample contains distinct serial numbers, each between one and the population size.",
            "The expected value of the maximum of k draws from 1 to N is k(N+1)/(k+1).",
        ],
        correctness:
            "For a sample of k distinct values from 1 to N, the maximum m has expectation k(N+1)/(k+1). Solving that equation for N gives m(k+1)/k - 1, which is exactly m(1 + 1/k) - 1, so the estimator is unbiased. The moment estimator is unbiased for the mean but ignores the hard upper bound, which is why it has a larger variance; the module shows both numbers next to the truth instead of claiming which one will win on a single sample.",
        complexityRationale:
            "A partial Fisher-Yates shuffle touches one pool entry per sampled item but needs the pool of size N, giving O(N) time and space. Scanning the k sampled serials is O(k), negligible beside the shuffle.",
        uses: [
            "Estimating production totals from serial numbers",
            "Auditing a population of devices or documents when only a sample is visible",
            "Teaching sufficient statistics and unbiased estimation",
        ],
        references: [
            "Ruggles and Brodie, An Empirical Approach to Economic Intelligence in World War II, 1947",
            "Johnson, Statistics and the German Tank Problem, 1994",
        ],
        workedExample:
            "Observing serials 12, 47, 83, 130, 155, 188, 191, 199 gives a maximum of 199 and k = 8. The estimate is 199 times 1.125 minus 1, about 222.9, close to the true 200, while the sample mean of 125.6 gives a moment estimate of about 250.2.",
    },
    id: "german-tank",
    name: "German Tank Problem",
    category: "statistics-probability",
    complexity: { time: "O(population + k)", space: "O(population)" },
    defaultInput: { population: 200, sampleSize: 8, seed: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "draw a random sample of serial numbers without replacement from the population",
        "record the largest serial number seen so far",
        "estimate the population size as m times one plus one over k, minus one",
        "alternatively estimate it as twice the sample mean minus one",
        "compare both estimates with the true population size",
        "done: report both estimates and their errors",
    ],
};

export default module;
