/**
 * multilevel-monte-carlo.ts - Multilevel Monte Carlo
 *
 * Multilevel Monte Carlo estimates an expectation by splitting it into a
 * telescoping sum of differences between approximations at increasing levels.
 * Cheap coarse levels carry most of the variance and are sampled heavily,
 * while expensive fine levels only need to correct the remaining bias. A pilot
 * run estimates each level's variance and cost, and the samples per level are
 * allocated to minimize the estimator variance for a fixed total cost.
 *
 * Time:  O(sum over levels of samples * 2^level)
 * Space: O(levels + samples per level)
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface MlmcInput {
    levels?: number;
    epsilon?: number;
    pilot?: number;
    seed?: number;
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function gaussian(rng: () => number): number {
    return Math.sqrt(-2 * Math.log(Math.max(1e-12, rng()))) * Math.cos(2 * Math.PI * rng());
}

/** Coupled fine-minus-coarse payoff difference at level l. */
function levelDifference(level: number, rng: () => number): number {
    const steps = 2 ** level;
    if (level === 0) {
        const walk = gaussian(rng);
        return Math.exp(walk);
    }
    const path: number[] = [];
    let walk = 0;
    for (let k = 0; k < steps; k += 1) {
        walk += gaussian(rng) / Math.sqrt(steps);
        path.push(walk);
    }
    let fineSum = 0;
    for (let k = 1; k <= steps; k += 1) fineSum += path[k - 1] ?? 0;
    let coarseSum = 0;
    for (let j = 2; j <= steps; j += 2) coarseSum += path[j - 1] ?? 0;
    const fine = Math.exp(fineSum / steps);
    const coarse = Math.exp((2 * coarseSum) / steps);
    return fine - coarse;
}

function mean(values: number[]): number {
    return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

function variance(values: number[]): number {
    if (values.length < 2) return 0;
    const m = mean(values);
    return values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1);
}

function makeCells(
    costs: number[],
    variances: number[],
    samples: number[],
    means: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const columns = [
        (l: number) => ({ label: costs[l]!.toFixed(0), value: costs[l]!, role: "cost" }),
        (l: number) => ({
            label: variances[l]!.toFixed(4),
            value: variances[l]!,
            role: "variance",
        }),
        (l: number) => ({ label: samples[l]!.toFixed(0), value: samples[l]!, role: "samples" }),
        (l: number) => ({ label: means[l]!.toFixed(4), value: means[l]!, role: "mean" }),
    ];
    for (let l = 0; l < costs.length; l += 1) {
        columns.forEach((column, col) => {
            const cell = column(l);
            entities.push({
                id: `cell-${l}-${col}`,
                type: "cell" as const,
                label: cell.label,
                value: cell.value,
                state: done
                    ? "sorted"
                    : l === active
                      ? "comparing"
                      : l < active
                        ? "visited"
                        : "idle",
                x: col,
                y: l,
                width: 0,
                height: 0,
                metadata: { level: l, col, role: cell.role },
            });
        });
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MlmcInput | null) ?? {};
    const levels = Math.min(7, Math.max(1, Math.floor(Number(task.levels ?? 4)) || 4));
    const epsilon = Math.max(1e-3, Number(task.epsilon ?? 0.05) || 0.05);
    const pilot = Math.min(2000, Math.max(20, Math.floor(Number(task.pilot ?? 200)) || 200));
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 99)) || 99);
    const rng = mulberry32(seed);
    const count = levels + 1;
    const costs = Array.from({ length: count }, (_, l) => 2 ** l);
    const variances = new Array<number>(count).fill(0);
    const samples = new Array<number>(count).fill(0);
    const means = new Array<number>(count).fill(0);
    const pilotSamples: number[][] = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(costs, variances, samples, means, -1, false),
        edges: [],
        description: `Multilevel Monte Carlo over ${count} level(s) targeting accuracy ${epsilon} with ${pilot} pilot sample(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { levels, count, epsilon, pilot, costs, seed },
    };
    step += 1;

    for (let l = 0; l < count; l += 1) {
        const draws = Array.from({ length: pilot }, () => levelDifference(l, rng));
        pilotSamples.push(draws);
        variances[l] = variance(draws);
        means[l] = mean(draws);
        samples[l] = pilot;
        yield {
            stepNumber: step,
            entities: makeCells(costs, variances, samples, means, l, false),
            edges: [],
            description: `Level ${l}: cost ${costs[l]}, pilot variance ${variances[l]!.toFixed(5)}, pilot mean ${means[l]!.toFixed(5)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { level: l, cost: costs[l], variance: variances[l], pilotMean: means[l] },
        };
        step += 1;
    }

    const proportions = Array.from({ length: count }, (_, l) =>
        Math.sqrt(Math.max(0, variances[l] ?? 0) / (costs[l] ?? 1)),
    );
    const sumProportions = proportions.reduce((a, b) => a + b, 0);
    yield {
        stepNumber: step,
        entities: makeCells(costs, variances, samples, means, -1, false),
        edges: [],
        description: `Optimal allocation is proportional to sqrt(variance / cost): ${proportions.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { proportions, sumProportions },
    };
    step += 1;

    const maxSamples = 20000;
    // Optimal N_l = sqrt(V_l / C_l) * sum_j sqrt(V_j C_j) / epsilon^2 for a variance target.
    const costWeight = costs.reduce(
        (sum, cost, l) => sum + Math.sqrt(Math.max(0, variances[l] ?? 0) * cost),
        0,
    );
    for (let l = 0; l < count; l += 1) {
        const weight = Math.sqrt(Math.max(0, variances[l] ?? 0) / (costs[l] ?? 1));
        samples[l] = Math.min(
            maxSamples,
            Math.max(pilot, Math.ceil((weight * costWeight) / (epsilon * epsilon))),
        );
    }
    yield {
        stepNumber: step,
        entities: makeCells(costs, variances, samples, means, -1, false),
        edges: [],
        description: `Scaled every level so the variance target epsilon squared is met: ${samples.map((value) => value.toFixed(0)).join(", ")} sample(s).`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { samples: [...samples], epsilon },
    };
    step += 1;

    const levelMeans = new Array<number>(count).fill(0);
    const levelVariances = new Array<number>(count).fill(0);
    for (let l = 0; l < count; l += 1) {
        const draws = Array.from({ length: samples[l] ?? 0 }, () => levelDifference(l, rng));
        levelMeans[l] = mean(draws);
        levelVariances[l] = variance(draws);
        variances[l] = levelVariances[l] ?? 0;
        means[l] = levelMeans[l] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(costs, variances, samples, means, l, false),
            edges: [],
            description: `Sampled level ${l} with ${samples[l]} draw(s): mean difference ${means[l]!.toFixed(5)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { level: l, samples: samples[l], mean: means[l], variance: variances[l] },
        };
        step += 1;
    }

    const estimate = levelMeans.reduce((a, b) => a + b, 0);
    yield {
        stepNumber: step,
        entities: makeCells(costs, variances, samples, means, -1, false),
        edges: [],
        description: `Summed the level means into the multilevel estimate ${estimate.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { estimate, levelMeans: [...levelMeans] },
    };
    step += 1;

    const estimatorVariance = levelVariances.reduce(
        (sum, value, l) => sum + value / Math.max(1, samples[l] ?? 1),
        0,
    );
    const error = Math.sqrt(estimatorVariance);
    const totalCost = samples.reduce((sum, value, l) => sum + value * (costs[l] ?? 1), 0);
    yield {
        stepNumber: step,
        entities: makeCells(costs, variances, samples, means, -1, false),
        edges: [],
        description: `Combined the level variances into an error of ${error.toFixed(5)} at a total cost of ${totalCost}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { estimatorVariance, error, totalCost },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(costs, variances, samples, means, -1, true),
        edges: [],
        description: `Done: estimate ${estimate.toFixed(5)} plus or minus ${error.toFixed(5)} for ${totalCost} units of work.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            estimate,
            error,
            totalCost,
            levels,
            samples: [...samples],
            variances: [...variances],
            costs: [...costs],
            levelMeans: [...levelMeans],
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A fine simulation is accurate but expensive, while a coarse one is cheap but biased. Multilevel Monte Carlo writes the fine expectation as the coarse expectation plus corrections, one for each level. Each correction is a difference between two coupled simulations, so its variance is small when the coarse and fine paths agree. That lets the algorithm spend most of its budget on cheap levels and only a few runs on the expensive ones.",
        invariants: [
            "The coupled fine and coarse paths share the same underlying Brownian increments.",
            "The telescoping sum of level differences equals the finest-level payoff minus nothing, so its expectation is the finest-level expectation.",
            "Levels with larger variance-to-cost ratio receive proportionally more samples.",
        ],
        correctness:
            "For each level the fine path and the coarse path are driven by the same increments, so the expectation of their payoff difference is exactly the difference of the two expectations. Summing over levels telescopes to the finest expectation. The sample means are unbiased for each level, so their sum is unbiased for the target. Allocating samples proportional to the square root of variance over cost minimizes the total variance for a fixed cost by Cauchy-Schwarz.",
        complexityRationale:
            "A level with 2^l steps costs 2^l per sample, so the total work is the sum of samples times cost over levels. The optimal allocation makes the variance contribution of every level equal, which is why the expensive levels need only a handful of samples. Space is linear in the number of levels plus the largest path used to draw one sample.",
        uses: [
            "Pricing financial derivatives under stochastic models",
            "Uncertainty quantification for partial differential equations",
            "Estimating expectations of stochastic simulations with tunable resolution",
        ],
        references: [
            "Giles, Multilevel Monte Carlo Path Simulation, Operations Research, 2008",
            "Heinrich, Multilevel Monte Carlo Methods, 2001",
        ],
        workedExample:
            "With four levels, level zero costs one step and level four costs sixteen. The pilot run shows the variance of the coupled difference shrinking as the level grows, so the allocation gives thousands of samples to level zero but only a few hundred to level four. The final estimate stays within the target error while the total cost is far below running every sample at the finest level.",
    },
    id: "multilevel-monte-carlo",
    name: "Multilevel Monte Carlo",
    category: "statistics-probability",
    complexity: { time: "O(sum_l N_l 2^l)", space: "O(levels + max N_l)" },
    defaultInput: { levels: 4, epsilon: 0.05, pilot: 200, seed: 99 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the number of levels L, the target accuracy epsilon, and a pilot sample count",
        "for each level l estimate the cost C_l = 2^l and the variance V_l of the coupled difference",
        "compute the optimal samples N_l proportional to sqrt(V_l / C_l)",
        "scale every N_l so the estimator variance reaches epsilon squared",
        "for each level draw N_l coupled fine and coarse paths and average the difference",
        "sum the level means into the multilevel estimate",
        "combine the level variances into the estimator error",
        "done: report the estimate, its error, and the total cost",
    ],
};

export default module;
