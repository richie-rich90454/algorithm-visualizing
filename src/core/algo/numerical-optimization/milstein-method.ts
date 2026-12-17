/**
 * milstein-method.ts - Milstein Scheme for Stochastic Differential Equations
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Euler-Maruyama scheme for dX = a(X) dt + b(X) dW keeps only the first
 * stochastic term. The Milstein scheme adds the second-order Ito correction
 * half b(X) b'(X) (dW^2 - dt), which removes the leading strong error caused by
 * the diffusion coefficient varying along the path. On geometric Brownian
 * motion, where b(x) = sigma x, the correction is exact for the diffusion and
 * the scheme converges much faster than Euler-Maruyama.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) for one path
 *   Space: O(steps) for the recorded path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the path value at each step; the current step is highlighted.
 *   - Metadata carries the Brownian increments, both paths, and the exact path.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SdeInput {
    mu?: number;
    sigma?: number;
    x0?: number;
    steps?: number;
    horizon?: number;
    seed?: number;
}

/** Deterministic uniform generator. */
function makeUniform(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

/** Box-Muller normal increments from a seeded uniform source. */
export function normalIncrements(count: number, seed: number): number[] {
    const uniform = makeUniform(seed);
    const out: number[] = [];
    while (out.length < count) {
        const u1 = Math.max(uniform(), 1e-12);
        const u2 = uniform();
        const radius = Math.sqrt(-2 * Math.log(u1));
        out.push(radius * Math.cos(2 * Math.PI * u2));
        if (out.length < count) {
            out.push(radius * Math.sin(2 * Math.PI * u2));
        }
    }
    return out;
}

/** Path bars, emphasizing the current step. */
function makeBars(path: number[], current: number): VisualEntity[] {
    const scale = Math.max(...path.map((value) => Math.abs(value)), 1);
    return path.map((value, index) => {
        const state: EntityState =
            index === current ? "comparing" : index < current ? "visited" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: value.toFixed(3),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: Math.max(1, Math.round((Math.abs(value) / scale) * 60)),
            metadata: { index },
        };
    });
}

/** The Milstein generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SdeInput | null) ?? {};
    const mu = typeof task.mu === "number" ? task.mu : 0.1;
    const sigma = typeof task.sigma === "number" ? task.sigma : 0.4;
    const x0 = typeof task.x0 === "number" && task.x0 > 0 ? task.x0 : 1;
    const steps =
        typeof task.steps === "number" ? Math.max(2, Math.min(64, Math.floor(task.steps))) : 16;
    const horizon = typeof task.horizon === "number" && task.horizon > 0 ? task.horizon : 1;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) >>> 0 : 7;
    const dt = horizon / steps;
    const increments = normalIncrements(steps, seed).map((value) => value * Math.sqrt(dt));

    const path: number[] = [x0];
    const euler: number[] = [x0];
    const exact: number[] = [x0];
    let brownian = 0;
    let step = 0;
    const meta = (extra: Record<string, number | number[]> = {}) => ({
        mu,
        sigma,
        dt,
        steps,
        increments,
        path: [...path],
        euler: [...euler],
        exact: [...exact],
        milsteinError: Math.abs((path[path.length - 1] ?? 0) - (exact[exact.length - 1] ?? 0)),
        eulerError: Math.abs((euler[euler.length - 1] ?? 0) - (exact[exact.length - 1] ?? 0)),
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeBars(path, 0),
        edges: [],
        description: `Geometric Brownian motion with drift ${mu}, diffusion ${sigma}, ${steps} steps of size ${dt.toFixed(4)}, starting at ${x0}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    for (let i = 0; i < steps; i += 1) {
        const dW = increments[i] ?? 0;
        const x = path[i] ?? 0;
        brownian += dW;

        yield {
            stepNumber: step,
            entities: makeBars(path, i),
            edges: [],
            description: `Step ${i}: Brownian increment dW = ${dW.toFixed(4)} (running W = ${brownian.toFixed(4)}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta({ increment: dW }),
        };
        step += 1;

        const drift = mu * x * dt;
        yield {
            stepNumber: step,
            entities: makeBars(path, i),
            edges: [],
            description: `Drift term a(x) dt = ${mu} * ${x.toFixed(3)} * ${dt.toFixed(4)} = ${drift.toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta({ increment: dW, drift }),
        };
        step += 1;

        const diffusion = sigma * x * dW;
        yield {
            stepNumber: step,
            entities: makeBars(path, i),
            edges: [],
            description: `Diffusion term b(x) dW = ${sigma} * ${x.toFixed(3)} * ${dW.toFixed(4)} = ${diffusion.toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta({ increment: dW, drift, diffusion }),
        };
        step += 1;

        const correction = 0.5 * sigma * sigma * x * (dW * dW - dt);
        yield {
            stepNumber: step,
            entities: makeBars(path, i),
            edges: [],
            description: `Milstein correction half b b' (dW^2 - dt) = ${correction.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta({ increment: dW, drift, diffusion, correction }),
        };
        step += 1;

        const nextMilstein = x + drift + diffusion + correction;
        const nextEuler =
            (euler[i] ?? 0) + mu * (euler[i] ?? 0) * dt + sigma * (euler[i] ?? 0) * dW;
        path.push(nextMilstein);
        euler.push(nextEuler);
        exact.push(x0 * Math.exp((mu - 0.5 * sigma * sigma) * (i + 1) * dt + sigma * brownian));
        yield {
            stepNumber: step,
            entities: makeBars(path, i + 1),
            edges: [],
            description: `Advance to ${nextMilstein.toFixed(4)}; Euler-Maruyama gives ${nextEuler.toFixed(4)} and the exact value is ${(exact[exact.length - 1] ?? 0).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta({ increment: dW, drift, diffusion, correction }),
        };
        step += 1;
    }

    const finalMilstein = path[path.length - 1] ?? 0;
    const finalEuler = euler[euler.length - 1] ?? 0;
    const finalExact = exact[exact.length - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeBars(path, steps),
        edges: [],
        description: `Done: exact ${finalExact.toFixed(4)}, Milstein ${finalMilstein.toFixed(4)} (error ${Math.abs(finalMilstein - finalExact).toFixed(5)}), Euler ${finalEuler.toFixed(4)} (error ${Math.abs(finalEuler - finalExact).toFixed(5)}).`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta(),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When the noise strength depends on the current value, a plain Euler step misjudges how much randomness the path has accumulated. Milstein adds one more term from Ito's formula, proportional to the derivative of the diffusion, which cancels that bias. For a multiplicative noise like sigma times x the correction is especially clean and the scheme becomes far more accurate at the same step size.",
        invariants: [
            "Every path starts at the initial value x0.",
            "The Brownian increments are shared by the Milstein, Euler, and exact paths.",
            "The exact path uses the same running Brownian sum as the numerical paths.",
            "The Milstein correction vanishes when the diffusion is constant.",
        ],
        correctness:
            "Ito's lemma expands f(X) to second order in dX, and dX contains a dW term whose square contributes dt. Keeping the dW^2 term produces the Milstein correction half b b' (dW^2 - dt). For geometric Brownian motion b(x) = sigma x and b'(x) = sigma, so the scheme has strong order one instead of the Euler order one half. The exact solution is x0 exp((mu - sigma^2/2) t + sigma W_t), which the test uses as an independent reference while rebuilding the recursion from the recorded increments.",
        complexityRationale:
            "Each step performs a constant number of arithmetic operations, so one path costs O(steps) time. Storing the path, the Euler path, and the exact path costs O(steps) space.",
        uses: [
            "Simulating stock prices and interest rates",
            "Numerical integration of stochastic differential equations",
            "Comparing higher-order schemes against Euler-Maruyama",
        ],
        references: [
            "Milstein, A Method of Second-Order Accuracy Integration of Stochastic Differential Equations, 1978",
            "Kloeden and Platen, Numerical Solution of Stochastic Differential Equations, 1992",
        ],
        workedExample:
            "With x = 1, dt = 0.0625, sigma = 0.4, and dW = 0.1, the drift is small, the diffusion is 0.4 times 0.1 = 0.04, and the Milstein correction is 0.5 times 0.16 times 1 times (0.01 - 0.0625) = -0.0042. The correction pulls the estimate back toward the exact path, which uses the same Brownian sum.",
    },
    id: "milstein-method",
    name: "Milstein Method",
    category: "numerical-optimization",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { mu: 0.1, sigma: 0.4, x0: 1, steps: 16, horizon: 1, seed: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "set the drift, diffusion, step size, and initial value",
        "draw a Brownian increment for each step from a seeded source",
        "add the drift a(x) times the step size; add the diffusion b(x) times the increment",
        "add the Milstein correction half b(x) b'(x) (increment squared minus step)",
        "advance to the next state and record it",
        "done: report the path and its error against the exact solution",
    ],
};

export default module;
