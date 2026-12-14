/**
 * sgld.ts - Stochastic Gradient Langevin Dynamics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SGLD turns a stochastic gradient step into an approximate Bayesian sampler.
 * Each update follows the log-posterior gradient, adds Gaussian noise whose
 * variance matches the step size, and slowly shrinks the step. The injected
 * noise explores the posterior while the gradient pulls toward its mode, so
 * the chain's stationary distribution approaches the target as the step decays.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) gradient and noise evaluations
 *   Space: O(steps) for the recorded chain
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each sample is a node at (step, value); the newest sample is highlighted.
 *   - Metadata records the gradient, noise, and annealed step for every move.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** One standard normal draw from two uniforms. */
function normal(rng: () => number): number {
    const u1 = Math.max(rng(), 1e-300);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Build one node per recorded sample. */
function makeNodes(samples: number[], active: number): VisualEntity[] {
    return samples.map((value, index) => ({
        id: `sample-${index}`,
        type: "node" as const,
        label: value.toFixed(2),
        value,
        state: (index === active ? "highlight" : "visited") as EntityState,
        x: index,
        y: value,
        width: 0,
        height: 0,
        metadata: { step: index, value },
    }));
}

/** The SGLD generator for a one-dimensional Gaussian target. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (
            input as {
                steps?: number;
                stepSize?: number;
                seed?: number;
                mean?: number;
                std?: number;
            } | null
        ) ?? {};
    const steps = typeof task.steps === "number" ? Math.max(1, task.steps) : 30;
    const baseStep = typeof task.stepSize === "number" ? task.stepSize : 0.1;
    const seed = typeof task.seed === "number" ? task.seed : 13;
    const mean = typeof task.mean === "number" ? task.mean : 0;
    const std = typeof task.std === "number" ? Math.max(task.std, 1e-6) : 1;
    const rng = makeRng(seed);

    let x = 0;
    let stepSize = baseStep;
    const samples: number[] = [x];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeNodes(samples, 0),
        edges: [],
        description: `Start at x = ${x.toFixed(4)} with base step ${baseStep}; target N(${mean}, ${std * std}).`,
        codeLineNumber: 0,
        layout: "point",
        meta: { step: 0, x, stepSize, gradient: 0, noise: 0, runningMean: x },
    };
    step += 1;

    for (let t = 0; t < steps; t += 1) {
        const gradient = -(x - mean) / (std * std);
        yield {
            stepNumber: step,
            entities: makeNodes(samples, samples.length - 1),
            edges: [],
            description: `Step ${t + 1}: log-target gradient ${gradient.toFixed(4)} at x = ${x.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { step: t + 1, x, stepSize, gradient, noise: 0, runningMean: average(samples) },
        };
        step += 1;

        const noise = normal(rng);
        yield {
            stepNumber: step,
            entities: makeNodes(samples, samples.length - 1),
            edges: [],
            description: `Drew Gaussian noise ${noise.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { step: t + 1, x, stepSize, gradient, noise, runningMean: average(samples) },
        };
        step += 1;

        stepSize = baseStep / Math.pow(1 + t, 0.55);
        yield {
            stepNumber: step,
            entities: makeNodes(samples, samples.length - 1),
            edges: [],
            description: `Annealed step size to ${stepSize.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { step: t + 1, x, stepSize, gradient, noise, runningMean: average(samples) },
        };
        step += 1;

        x += 0.5 * stepSize * gradient + Math.sqrt(stepSize) * noise;
        samples.push(x);
        yield {
            stepNumber: step,
            entities: makeNodes(samples, samples.length - 1),
            edges: [],
            description: `Moved to x = ${x.toFixed(4)}; running mean ${average(samples).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: {
                step: t + 1,
                x,
                stepSize,
                gradient,
                noise,
                runningMean: average(samples),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(samples, -1),
        edges: [],
        description: `Done: final sample ${x.toFixed(4)}, running mean ${average(samples).toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            step: steps,
            x,
            stepSize,
            gradient: 0,
            noise: 0,
            runningMean: average(samples),
        },
    };
}

/** Arithmetic mean of the recorded samples. */
function average(values: number[]): number {
    if (values.length === 0) {
        return 0;
    }
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** The SGLD module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A gradient step alone would slide to the nearest mode and stop. Adding noise with variance proportional to the step size makes the walk jitter around the mode, visiting regions in proportion to their probability. Shrinking the step over time reduces the jitter, so the chain settles into the posterior instead of wandering forever.",
        invariants: [
            "The noise variance equals the step size used in the same update.",
            "The gradient is the exact log-density gradient of the Gaussian target.",
            "The step size is non-increasing because the annealing exponent is positive.",
        ],
        correctness:
            "For a fixed step size, the Euler-Maruyama discretization of the Langevin diffusion has the target density as its stationary distribution up to a discretization error. With a decreasing step sequence that satisfies the Robbins-Monro conditions, the average of the iterates converges to the posterior expectation, and the injected Gaussian noise is what supplies the exploration that a plain gradient method lacks.",
        complexityRationale:
            "Every step evaluates one gradient and two uniform draws, a constant amount of work, so the run is linear in the number of steps. The visualization stores one node per sample, which is the only growing memory.",
        uses: [
            "Bayesian inference on large data sets with minibatch gradients",
            "Posterior sampling in deep latent variable models",
            "Uncertainty estimation for neural network weights",
        ],
        references: [
            "Welling and Teh, Bayesian Learning via Stochastic Gradient Langevin Dynamics, ICML 2011",
            "Robbins and Monro, A Stochastic Approximation Method, Annals of Mathematical Statistics, 1951",
        ],
        workedExample:
            "Targeting N(2, 1) from x = 0 with base step 0.1: the first gradient is 2, the first step is about 0.1, so x moves by roughly 0.1 plus noise of size 0.32. After many steps the running mean approaches 2 while the annealed noise keeps shrinking.",
    },
    id: "sgld",
    name: "Stochastic Gradient Langevin Dynamics",
    category: "ml-ai",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { steps: 30, stepSize: 0.1, seed: 13, mean: 0, std: 1 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize x and the base step size",
        "for each step compute the log-target gradient at x",
        "draw standard Gaussian noise",
        "shrink the step size by the annealing schedule",
        "move x by half the step times the gradient plus sqrt(step) times noise",
        "done: report the final sample and running mean",
    ],
};

export default module;
