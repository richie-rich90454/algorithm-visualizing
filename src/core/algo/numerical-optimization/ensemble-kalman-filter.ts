/**
 * ensemble-kalman-filter.ts - Ensemble Kalman Filter in One Dimension
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The ensemble Kalman filter represents a probability distribution by a cloud
 * of samples instead of a covariance matrix. Each member is advanced through
 * the model with random process noise, the sample mean and variance are formed
 * from the members, and an observation pulls every member toward it by the
 * Kalman gain K = P / (P + R). Because P and R are scalars here, the update is
 * cheap and the method stays exact in the linear-Gaussian limit as the ensemble
 * grows. Unlike the classical Kalman filter it never stores a covariance
 * matrix, which is why it scales to high-dimensional models.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) per time step for N ensemble members
 *   Space: O(N) for the members
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per ensemble member, plus bars for the estimate and the truth.
 *   - The observation arrives as a scalar in the frame metadata.
 *   - The final frame reports the estimation error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface EnkfInput {
    ensembleSize?: number;
    steps?: number;
    processNoise?: number;
    observationNoise?: number;
    seed?: number;
}

/** Deterministic 32-bit linear congruential generator in [0, 1). */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function mean(values: number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
}

function variance(values: number[]): number {
    if (values.length < 2) return 0;
    const mu = mean(values);
    return (
        values.reduce((sum, value) => sum + (value - mu) * (value - mu), 0) / (values.length - 1)
    );
}

/** Build bars for the members, the estimate, and the truth. */
function makeBars(
    members: number[],
    estimate: number,
    truth: number,
    active: string,
): VisualEntity[] {
    const entities: VisualEntity[] = members.map((value, index) => ({
        id: `member-${index}`,
        type: "bar" as const,
        label: value.toFixed(2),
        value,
        state: (active === "forecast"
            ? "comparing"
            : active === "analysis"
              ? "highlight"
              : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: "member" },
    }));
    entities.push({
        id: "estimate",
        type: "bar",
        label: `estimate ${estimate.toFixed(3)}`,
        value: estimate,
        state: active === "estimate" ? "sorted" : "active",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: members.length, role: "estimate" },
    });
    entities.push({
        id: "truth",
        type: "bar",
        label: `truth ${truth.toFixed(3)}`,
        value: truth,
        state: "path",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: members.length + 1, role: "truth" },
    });
    return entities;
}

/** The ensemble Kalman filter generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EnkfInput | null) ?? {};
    const ensembleSize =
        typeof task.ensembleSize === "number"
            ? Math.max(4, Math.min(64, Math.floor(task.ensembleSize)))
            : 32;
    const steps =
        typeof task.steps === "number" ? Math.max(1, Math.min(12, Math.floor(task.steps))) : 6;
    const processNoise =
        typeof task.processNoise === "number" && task.processNoise > 0 ? task.processNoise : 0.5;
    const observationNoise =
        typeof task.observationNoise === "number" && task.observationNoise > 0
            ? task.observationNoise
            : 1;
    const random = makeRandom(typeof task.seed === "number" ? task.seed : 2024);

    const members = Array.from({ length: ensembleSize }, () => (random() * 2 - 1) * 3);
    let truth = 0;
    let estimate = mean(members);
    let step = 0;

    const meta = (extra: Record<string, number | string | boolean | number[]> = {}) => ({
        ensembleSize,
        mean: mean(members),
        variance: variance(members),
        estimate,
        truth,
        observation: 0,
        gain: 0,
        phase: "running",
        ...extra,
    });

    yield {
        stepNumber: step++,
        entities: makeBars(members, estimate, truth, "init"),
        edges: [],
        description: `Initialized ${ensembleSize} ensemble members around the initial state with estimate ${estimate.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta({ phase: "setup" }),
    };

    for (let t = 1; t <= steps; t += 1) {
        truth += 1;
        const observed = truth + (random() * 2 - 1) * observationNoise * Math.sqrt(3);
        yield {
            stepNumber: step++,
            entities: makeBars(members, estimate, truth, "observe"),
            edges: [],
            description: `Step ${t}: a new observation y = ${observed.toFixed(3)} arrives while the truth is ${truth.toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta({ phase: "observe", observation: observed, step: t }),
        };

        for (let i = 0; i < members.length; i += 1) {
            members[i] = (members[i] ?? 0) + 1 + (random() * 2 - 1) * processNoise * Math.sqrt(3);
        }
        yield {
            stepNumber: step++,
            entities: makeBars(members, estimate, truth, "forecast"),
            edges: [],
            description: `Forecast: every member advanced by one with process noise; prior mean ${mean(members).toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta({ phase: "forecast", observation: observed, step: t }),
        };

        const priorMean = mean(members);
        const priorVariance = variance(members);
        yield {
            stepNumber: step++,
            entities: makeBars(members, estimate, truth, "stats"),
            edges: [],
            description: `Ensemble statistics: mean ${priorMean.toFixed(3)} and sample variance ${priorVariance.toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta({
                phase: "statistics",
                observation: observed,
                priorMean,
                priorVariance,
                step: t,
            }),
        };

        const observationVariance = observationNoise * observationNoise;
        const gain = priorVariance / (priorVariance + observationVariance);
        yield {
            stepNumber: step++,
            entities: makeBars(members, estimate, truth, "gain"),
            edges: [],
            description: `Kalman gain K = ${priorVariance.toFixed(3)} / (${priorVariance.toFixed(3)} + ${observationVariance.toFixed(3)}) = ${gain.toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta({ phase: "gain", observation: observed, gain, priorVariance, step: t }),
        };

        for (let i = 0; i < members.length; i += 1) {
            members[i] = (members[i] ?? 0) + gain * (observed - priorMean);
        }
        estimate = mean(members);
        yield {
            stepNumber: step++,
            entities: makeBars(members, estimate, truth, "analysis"),
            edges: [],
            description: `Analysis: each member moved by K times the innovation ${(observed - priorMean).toFixed(3)}; posterior variance ${variance(members).toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta({ phase: "analysis", observation: observed, gain, priorVariance, step: t }),
        };

        yield {
            stepNumber: step++,
            entities: makeBars(members, estimate, truth, "estimate"),
            edges: [],
            description: `Estimate ${estimate.toFixed(3)} with spread ${Math.sqrt(variance(members)).toFixed(3)}; error to truth ${Math.abs(estimate - truth).toFixed(3)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: meta({ phase: "estimate", observation: observed, gain, step: t }),
        };
    }

    yield {
        stepNumber: step,
        entities: makeBars(members, estimate, truth, "done"),
        edges: [],
        description: `Done after ${steps} step(s): estimate ${estimate.toFixed(3)} versus truth ${truth.toFixed(3)}, error ${Math.abs(estimate - truth).toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: meta({ phase: "done", error: Math.abs(estimate - truth) }),
    };
}

/** The ensemble Kalman filter module. */
const module: AlgorithmModule = {
    id: "ensemble-kalman-filter",
    name: "Ensemble Kalman Filter",
    category: "numerical-optimization",
    complexity: { time: "O(N) per step", space: "O(N)" },
    defaultInput: {
        ensembleSize: 32,
        steps: 6,
        processNoise: 0.5,
        observationNoise: 1,
        seed: 2024,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize N ensemble members around the initial state",
        "for each time step with observation y",
        "forecast: advance every member with the model and process noise",
        "compute the ensemble mean and sample variance",
        "set the Kalman gain K = variance / (variance + observation noise)",
        "analysis: update each member x_i = x_i + K (y - mean)",
        "report the updated mean as the estimate and its spread as uncertainty",
        "done: summarize the estimation error against the truth",
    ],
    education: {
        intuition:
            "Instead of tracking a mean and a covariance matrix, keep a crowd of guesses. Push the whole crowd through the model, and its spread tells you how uncertain you are. A measurement pulls the crowd toward the observed value, harder when the crowd is wide and the sensor is precise, softer when the sensor is noisy. The average of the crowd is the estimate and its width is the uncertainty.",
        invariants: [
            "The gain always lies between zero and one.",
            "The posterior sample variance is no larger than the prior variance when the gain is in range.",
            "Every member is updated by the same gain times the same innovation.",
            "The estimate equals the mean of the members after the analysis.",
        ],
        correctness:
            "For a linear model with Gaussian noise, the Kalman filter is the optimal linear estimator and its update is x + K (y - H x) with K = P H^T (H P H^T + R)^-1. In one dimension with H = 1 this is exactly the formula used here. The ensemble replaces P with its unbiased sample estimate, so the update converges to the exact filter as N grows by the law of large numbers. The analysis step preserves the ensemble mean shift and shrinks the spread by the factor (1 - K).",
        complexityRationale:
            "Each step touches every member a constant number of times to forecast, accumulate moments, and update, so one step costs O(N). The members are the only persistent state, giving O(N) space instead of the O(d^2) covariance of the classical filter in d dimensions.",
        uses: [
            "Weather and ocean data assimilation",
            "State estimation in robotics and reservoir modeling",
            "Online parameter estimation for nonlinear simulators",
        ],
        references: [
            "Evensen, The Ensemble Kalman Filter: Theoretical Formulation and Practical Implementation, 2003",
            "Burgers, van Leeuwen, and Evensen, Analysis Scheme in the Ensemble Kalman Filter, 1998",
            "Kalman, A New Approach to Linear Filtering and Prediction Problems, 1960",
        ],
        workedExample:
            "Suppose the prior members average 1.0 with variance 4.0 and the observation noise variance is 1.0. The gain is 4/5 = 0.8. If the observation is 2.0, the innovation is 1.0, every member moves by 0.8, and the new mean is 1.8 with variance shrunk to about 0.16.",
    },
};

export default module;
