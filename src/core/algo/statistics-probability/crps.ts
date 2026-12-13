/**
 * crps.ts - Continuous Ranked Probability Score
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The continuous ranked probability score rates a probabilistic forecast
 * against one observation. It rewards forecasts whose whole distribution sits
 * near the truth, not just its mean. For an ensemble forecast it equals the
 * average absolute error to the observation minus half the average pairwise
 * distance inside the ensemble, which is also the squared area between the
 * forecast cumulative curve and the step curve at the observation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per ensemble member, plus a bar for the observation.
 *   - The observation is yellow; members are visited or sorted.
 *   - meta carries both score terms and the final value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CrpsInput {
    forecast: number[];
    observation: number;
}

function makeEntities(forecast: number[], observation: number, sorted: boolean): VisualEntity[] {
    const entities: VisualEntity[] = forecast.map((value, index) => ({
        id: `member-${index}`,
        type: "bar" as const,
        label: `f${index}: ${value.toFixed(2)}`,
        value,
        state: (sorted ? "sorted" : "visited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, member: true },
    }));
    entities.push({
        id: "observation",
        type: "bar" as const,
        label: `y: ${observation.toFixed(2)}`,
        value: observation,
        state: "pivot" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { member: false },
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<CrpsInput> | null) ?? {};
    const forecast = Array.isArray(task.forecast) && task.forecast.length > 0
        ? task.forecast.map((value) => Number(value) || 0)
        : [2.0, 2.5, 3.0, 3.5, 4.0];
    const observation = typeof task.observation === "number" ? task.observation : 3.2;
    const n = forecast.length;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(forecast, observation, false),
        edges: [],
        description: `Forecast ensemble of ${n} members against observation ${observation.toFixed(2)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, observation, forecast: [...forecast] },
    };
    step += 1;

    const sorted = [...forecast].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, observation, true),
        edges: [],
        description: `Sorted ensemble: ${sorted.map((value) => value.toFixed(2)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, observation, sorted: [...sorted] },
    };
    step += 1;

    const term1 = sorted.reduce((sum, value) => sum + Math.abs(value - observation), 0) / n;
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, observation, true),
        edges: [],
        description: `Average absolute error to the observation is ${term1.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n, observation, term1 },
    };
    step += 1;

    const pairwise = sorted.reduce((sum, value, index) => sum + value * (2 * index - n + 1), 0);
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, observation, true),
        edges: [],
        description: `Sorted pairwise total is ${pairwise.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { n, observation, pairwise },
    };
    step += 1;

    const term2 = pairwise / (n * n);
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, observation, true),
        edges: [],
        description: `Half the average pairwise distance is ${term2.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n, observation, term2 },
    };
    step += 1;

    const crps = term1 - term2;
    yield {
        stepNumber: step,
        entities: makeEntities(sorted, observation, true),
        edges: [],
        description: `CRPS = ${term1.toFixed(4)} - ${term2.toFixed(4)} = ${crps.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n, observation, term1, term2, crps },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(sorted, observation, true),
        edges: [],
        description: `Done: continuous ranked probability score ${crps.toFixed(5)} (lower is better).`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, observation, sorted: [...sorted], term1, term2, crps },
    };
}

const module: AlgorithmModule = {
    id: "crps",
    name: "Continuous Ranked Probability Score",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { forecast: [2.0, 2.5, 3.0, 3.5, 4.0], observation: 3.2 },
    visualType: "array",
    run,
    pseudocode: [
        "read the forecast ensemble and the observed value",
        "sort the ensemble from smallest to largest",
        "average the absolute error between each member and the observation",
        "accumulate the pairwise differences between sorted members",
        "divide the pairwise total by the squared ensemble size",
        "subtract the second term from the first to get the score",
        "done: report the continuous ranked probability score",
    ],
    education: {
        intuition:
            "A good probabilistic forecast puts mass where the truth lands and nowhere else. The score compares the forecast's cumulative curve with the step curve that jumps at the observation: the squared area between them is small only when the forecast rises near the observed value. The ensemble formula is the same quantity written with averages of distances.",
        invariants: [
            "The score is nonnegative for every ensemble and observation.",
            "Adding a member far from the observation can only be penalized, never rewarded.",
            "For a one-member ensemble the score reduces to the absolute error.",
        ],
        correctness:
            "For an empirical distribution the integral of the squared difference between its cumulative function and the indicator of the observation equals the mean absolute error minus half the mean pairwise distance. Expanding the integral and exchanging it with the finite sums gives exactly the two terms computed here. Because the integrand is a squared difference, the score is minimized by a forecast concentrated at the observation, which is the defining property of a proper scoring rule.",
        complexityRationale:
            "Sorting the ensemble costs O(n log n); both terms are then single passes, the pairwise total using the closed form with coefficient 2k - n + 1 for the k-th sorted value. Only the sorted copy and a few scalars are stored, so space is O(n).",
        uses: [
            "Evaluating weather and hydrological ensemble forecasts",
            "Comparing probabilistic regression models",
            "Scoring predictive distributions in uncertainty quantification",
        ],
        references: [
            "Matheson and Winkler, Scoring Rules for Continuous Probability Distributions, Management Science, 1976",
            "Gneiting and Raftery, Strictly Proper Scoring Rules, Prediction, and Estimation, JASA, 2007",
        ],
        workedExample:
            "For the ensemble 2, 2.5, 3, 3.5, 4 and observation 3.2, the average absolute error is 0.72. The pairwise total is 2.5, so the second term is 0.1 and the score is 0.62. A tighter ensemble around 3.2 would lower the first term and raise the second only slightly, giving a smaller score.",
    },
};

export default module;
