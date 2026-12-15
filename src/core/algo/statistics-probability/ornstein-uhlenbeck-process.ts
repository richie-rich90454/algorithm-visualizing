/**
 * ornstein-uhlenbeck-process.ts - The Ornstein-Uhlenbeck Process
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Ornstein-Uhlenbeck process is the continuous-time analogue of a spring
 * pulled toward equilibrium while being shaken: dX = theta (mu - X) dt +
 * sigma dW. The pull term makes the process mean-reverting, and the noise term
 * keeps it random. It is the unique stationary Gaussian Markov process, so it
 * appears whenever a quantity is nudged back toward a long-run level. This
 * module simulates an exact discretization with a seeded shock generator and
 * shows the decay, the drift, the diffusion, and the recorded path.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) for T time steps
 *   Space: O(T) for the recorded path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per time step shows the path value.
 *   - The newest value is yellow; older values are green.
 *   - Meta data carries the shock, the drift, the diffusion, and the variance.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface OuInput {
    theta?: number;
    mu?: number;
    sigma?: number;
    dt?: number;
    x0?: number;
    steps?: number;
    seed?: number;
}

/** Deterministic 32-bit generator (mulberry32). */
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

/** Standard normal shock by the Box-Muller transform. */
function normal(random: () => number): number {
    const u1 = Math.max(random(), 1e-12);
    const u2 = random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function makeCells(path: number[]): VisualEntity[] {
    return path.map((value, index) => ({
        id: `step-${index}`,
        type: "cell" as const,
        label: value.toFixed(3),
        value,
        state: index === path.length - 1 ? ("comparing" as const) : ("sorted" as const),
        x: index * 70,
        y: 0,
        width: 60,
        height: 40,
        metadata: { row: 0, col: index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OuInput | null) ?? {};
    const theta = typeof task.theta === "number" ? Math.max(task.theta, 1e-6) : 2;
    const mu = typeof task.mu === "number" ? task.mu : 1;
    const sigma = typeof task.sigma === "number" ? task.sigma : 0.3;
    const dt = typeof task.dt === "number" ? task.dt : 0.1;
    const x0 = typeof task.x0 === "number" ? task.x0 : 0;
    const steps = Math.max(1, Math.floor(task.steps ?? 8));
    const seed = task.seed ?? 42;
    const random = mulberry32(seed);
    const decay = Math.exp(-theta * dt);
    const varianceFactor = sigma * Math.sqrt((1 - decay * decay) / (2 * theta));
    const path = [x0];
    const stationaryVariance = (sigma * sigma) / (2 * theta);
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(path),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: 1,
            cols: path.length,
            theta,
            mu,
            sigma,
            dt,
            decay,
            varianceFactor,
            stationaryVariance,
            path: [...path],
            value: path[path.length - 1] ?? 0,
            ...extra,
        },
    });

    yield snap(`Read rate ${theta}, mean ${mu}, volatility ${sigma}, and step ${dt}.`, 0);
    step += 1;
    yield snap(`Start at ${x0} and seed the shock generator with ${seed}.`, 1);
    step += 1;

    for (let t = 1; t <= steps; t += 1) {
        const z = normal(random);
        yield snap(`Step ${t}: draw a standard normal shock z = ${z.toFixed(4)}.`, 2, { shock: z });
        step += 1;

        const current = path[path.length - 1] ?? 0;
        const drift = current * decay + mu * (1 - decay);
        const noise = varianceFactor * z;
        const next = drift + noise;
        yield snap(
            `Decay toward the mean gives drift ${drift.toFixed(4)} and diffusion ${noise.toFixed(4)}.`,
            3,
            { shock: z, drift, noise, candidate: next },
        );
        step += 1;

        path.push(next);
        yield snap(`Record x_${t} = ${next.toFixed(4)}.`, 4, { drift, noise });
        step += 1;
    }

    const mean = path.reduce((a, b) => a + b, 0) / path.length;
    yield snap(
        `Done: path mean ${mean.toFixed(4)}, stationary mean ${mu}, stationary variance ${stationaryVariance.toFixed(4)}.`,
        5,
        { pathMean: mean },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a value tied to a level by a soft spring while random kicks keep arriving. The farther it sits from the level, the stronger the pull back, and the kicks add unpredictable jitter. That balance produces a process that wanders but never drifts away forever, and its long-run spread depends on how strong the pull is compared with the noise.",
        invariants: [
            "The conditional mean moves a fixed fraction of the gap to mu at each step.",
            "The conditional variance never exceeds the stationary variance sigma^2 / (2 theta).",
            "The process is Gaussian whenever the initial value is Gaussian or fixed.",
        ],
        correctness:
            "The stochastic differential equation is linear, so its exact solution over a step of length dt is x e^{-theta dt} + mu (1 - e^{-theta dt}) plus a Gaussian term with variance sigma^2 (1 - e^{-2 theta dt}) / (2 theta). The code applies exactly this recursion with a standard normal shock, so every recorded value is a draw from the exact transition law. Taking the limit of the variance as the number of steps grows gives the stationary variance sigma^2 / (2 theta).",
        complexityRationale:
            "Each step performs a constant number of arithmetic operations and one shock, so T steps take O(T) time. Keeping the whole path for display costs O(T) space.",
        uses: [
            "Modeling mean-reverting interest rates and spreads",
            "Velocity of a particle under friction in physics",
            "Continuous-time priors in Gaussian process models",
        ],
        references: [
            "Uhlenbeck and Ornstein, On the Theory of the Brownian Motion, Physical Review 1930",
            "Gillespie, Exact Numerical Simulation of the Ornstein-Uhlenbeck Process, Physical Review E 1996",
        ],
        workedExample:
            "With theta 2, mu 1, sigma 0.3, dt 0.1, and x = 0, the decay is 0.8187 and the variance factor is 0.0861. A shock of 1 gives drift 0.1813 and diffusion 0.0861, so the next value is 0.2674. The same shock applied at x = 1 gives drift 1 and value 1.0861, which shows the pull toward the mean.",
    },
    id: "ornstein-uhlenbeck-process",
    name: "Ornstein-Uhlenbeck Process",
    category: "statistics-probability",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: { theta: 2, mu: 1, sigma: 0.3, dt: 0.1, x0: 0, steps: 8, seed: 42 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the rate, the long-run mean, the volatility, and the step size",
        "set the initial value and seed the shock generator",
        "for each step draw a standard normal shock",
        "decay the gap to the mean and add the diffusion term",
        "record the new value on the path",
        "done: report the path, its mean, and the stationary variance",
    ],
};

export default module;
