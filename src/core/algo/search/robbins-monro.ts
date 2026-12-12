/**
 * robbins-monro.ts – Robbins-Monro Stochastic Approximation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Robbins-Monro finds a root of a monotone function M(θ) = α when each query
 * returns only a noisy value Y(θ) = M(θ) + noise. It starts at a guess and
 * moves opposite the observed error, with a step size that shrinks as
 * a/(n+1). The shrinking step averages out the noise: early steps make large
 * corrections, late steps settle the estimate. The classical conditions
 * Σ a_n = ∞ and Σ a_n² < ∞ guarantee convergence in mean square when the
 * noise has bounded variance and M crosses the target at a nonzero slope.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations) – one function query and one update per step
 *   Space: O(iterations) for the recorded estimates and observations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Top row: the estimate θ_n after each update.
 *   - Bottom row: the noisy observation Y_n that produced that update.
 *   - The newest estimate is YELLOW (comparing), older observations are PINK
 *     (highlight), and the final estimate is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic for a fixed seed, even though the model is noisy.
 *   - Requires M to be monotone and the target to lie in its range.
 *   - The step sequence is what separates it from a plain gradient step.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface RobbinsMonroInput {
    start?: number;
    target?: number;
    step?: number;
    iterations?: number;
    noise?: number;
    seed?: number;
}

/** The monotone response function whose root is sought. */
function response(theta: number): number {
    return theta ** 3 + theta;
}

/** Small deterministic PRNG so noisy runs can be replayed exactly. */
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

/** Read and clamp the experiment parameters. */
function normalize(input: unknown): Required<RobbinsMonroInput> {
    const task = (input as RobbinsMonroInput | null) ?? {};
    return {
        start: Number.isFinite(task.start) ? (task.start as number) : 1.5,
        target: Number.isFinite(task.target) ? (task.target as number) : 0.5,
        step: Math.max(0.01, Math.min(2, task.step ?? 0.2)),
        iterations: Math.max(4, Math.min(24, Math.floor(task.iterations ?? 14))),
        noise: Math.max(0, Math.min(5, task.noise ?? 0.2)),
        seed: Math.floor(task.seed ?? 7),
    };
}

/** Two rows of cells: estimates on top, observations below. */
function makeCells(
    estimates: number[],
    observations: number[],
    iterations: number,
    finalStep: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let col = 0; col <= iterations; col += 1) {
        const estimate = col < estimates.length ? estimates[col] : undefined;
        const observation = col < observations.length ? observations[col] : undefined;

        let estimateState: EntityState = "unvisited";
        if (estimate !== undefined) {
            if (finalStep && col === estimates.length - 1) {
                estimateState = "sorted";
            } else if (col === estimates.length - 1) {
                estimateState = "comparing";
            } else {
                estimateState = "idle";
            }
        }
        entities.push({
            id: `estimate-${col}`,
            type: "cell",
            label: estimate === undefined ? "" : estimate.toFixed(3),
            value: estimate ?? 0,
            state: estimateState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col, iteration: col },
        });

        let observationState: EntityState = "unvisited";
        if (observation !== undefined) {
            observationState = col === observations.length - 1 ? "highlight" : "visited";
        }
        entities.push({
            id: `observation-${col}`,
            type: "cell",
            label: observation === undefined ? "" : observation.toFixed(3),
            value: observation ?? 0,
            state: observationState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col, iteration: col },
        });
    }
    return entities;
}

/** The Robbins-Monro generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { start, target, step, iterations, noise, seed } = normalize(input);
    const random = mulberry32(seed);

    const estimates: number[] = [start];
    const observations: number[] = [];

    let stepIndex = 0;
    let currentStep = step;
    let current = start;
    let observation = 0;
    let finalStep = false;

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: stepIndex++,
        entities: makeCells(estimates, observations, iterations, finalStep),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            iterations,
            target,
            estimate: current,
            observation,
            stepSize: currentStep,
            ...extra,
        },
    });

    yield frame(0, `Starting at θ = ${start} and seeking the root where M(θ) = ${target}.`);

    for (let n = 0; n < iterations; n += 1) {
        yield frame(1, `Iteration ${n}: preparing the next noisy query.`);

        const perturbation = (random() * 2 - 1) * noise;
        observation = response(current) + perturbation;
        observations.push(observation);
        yield frame(2, `Observed Y = ${observation.toFixed(3)} at θ = ${current.toFixed(3)}.`);

        currentStep = step / (n + 1);
        const next = current - currentStep * (observation - target);
        current = Math.max(-1e6, Math.min(1e6, next));
        estimates.push(current);
        yield frame(3, `Updated θ ← ${current.toFixed(3)} with step ${currentStep.toFixed(4)}.`);
    }

    finalStep = true;
    yield frame(
        4,
        `Done after ${iterations} steps: θ = ${current.toFixed(4)} estimates the root.`,
        {
            finalEstimate: current,
        },
    );
}

/** The Robbins-Monro module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "You can find where a monotone dial reads a target even if the dial is noisy by nudging it opposite the error. Big early nudges make progress; smaller late nudges average away the noise. The Robbins-Monro rule makes that intuition precise with a step size proportional to one over the step count.",
        invariants: [
            "Each update depends only on the current estimate and the current noisy observation.",
            "The step sizes are positive, sum to infinity, and have a finite sum of squares.",
            "For a monotone response crossing the target, the expected update points toward the root.",
        ],
        correctness:
            "Write the error as e_n = θ_n − θ*. The update is e_{n+1} = e_n − a_n (M(θ_n) − α) − a_n noise. By monotonicity the deterministic term points back toward zero, and the classical Robbins-Monro conditions shrink the noise contribution to zero while allowing the deterministic term to keep moving. Hence the estimates converge to θ* in mean square, and the recorded sequence approaches the root.",
        complexityRationale:
            "Each iteration performs one response evaluation, one noise draw, and one arithmetic update, so time is linear in the number of iterations. Recording every estimate and observation costs linear space. Convergence rate is governed by the step sequence; a harmonic step gives the standard stochastic-approximation rate.",
        uses: [
            "Calibrating a simulation with noisy measurements",
            "Online estimation of a threshold or quantile",
            "Reinforcement learning and stochastic optimization updates",
        ],
        references: [
            "H. Robbins and S. Monro, A Stochastic Approximation Method, Annals of Mathematical Statistics, 1951",
            "H. J. Kushner and G. G. Yin, Stochastic Approximation and Recursive Algorithms and Applications, Springer, 2003",
        ],
        workedExample:
            "With M(θ) = θ³ + θ, target 0.5, start 1.5, and step 0.2, the first query observes about 4.875. The error is 4.375, so θ moves to 1.5 − 0.2 · 4.375 = 0.625. The next step halves the step size, observes about 0.869, and moves to roughly 0.588. The estimates settle near the true root 0.423 as the step size keeps shrinking.",
    },
    id: "robbins-monro",
    name: "Robbins-Monro Stochastic Approximation",
    category: "searching",
    complexity: { time: "O(iterations)", space: "O(iterations)" },
    defaultInput: { start: 1.5, target: 0.5, step: 0.2, iterations: 14, noise: 0.2, seed: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the estimate θ to the start value and fix the target α",
        "repeat for n ← 0 to budget-1:",
        "observe a noisy value Y ← M(θ) + noise",
        "update θ ← θ − (a/(n+1)) · (Y − α)",
        "done: return θ as the estimate of the root where M(θ) = α",
    ],
};

export default module;
