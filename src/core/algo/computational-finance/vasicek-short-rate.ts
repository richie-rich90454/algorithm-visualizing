/**
 * vasicek-short-rate.ts - Vasicek Short-Rate Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Simulates the Vasicek short rate, a mean-reverting Gaussian process. The
 * continuous-time SDE dr = speed (mean - r) dt + volatility dW has an exact
 * discrete solution: the rate decays toward the long-run mean by a factor
 * exp(-speed dt) and receives a normal shock whose variance matches the
 * stationary distribution. The module uses a seeded generator so the same
 * input always produces the same path.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps)
 *   Space: O(steps) for the displayed path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each simulated rate is a bar; the newest bar is YELLOW.
 *   - Earlier bars are GREEN once appended.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    rate0?: number;
    mean?: number;
    speed?: number;
    volatility?: number;
    steps?: number;
    dt?: number;
    seed?: number;
}

/** Seeded standard normal draws from a 32-bit linear congruential generator. */
function makeNormal(seed: number): () => number {
    let state = Math.floor(seed) >>> 0 || 1;
    const uniform = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return (state + 0.5) / 4294967296;
    };
    return (): number => {
        const u1 = Math.max(uniform(), 1e-12);
        const u2 = uniform();
        return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    };
}

/** Bars for the path so far; the last value is the active one. */
function makeBars(path: number[], done: boolean): VisualEntity[] {
    return path.map((value, index) => {
        const last = index === path.length - 1;
        const state: EntityState = done || !last ? "sorted" : "comparing";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: value.toFixed(4),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { step: index, rate: value },
        };
    });
}

/** The Vasicek generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rate0 = Number.isFinite(task.rate0) ? Number(task.rate0) : 0.05;
    const mean = Number.isFinite(task.mean) ? Number(task.mean) : 0.06;
    const speed = Number.isFinite(task.speed) ? Math.max(1e-6, Number(task.speed)) : 0.3;
    const volatility = Number.isFinite(task.volatility)
        ? Math.max(0, Number(task.volatility))
        : 0.01;
    const steps = Number.isFinite(task.steps)
        ? Math.max(1, Math.min(30, Math.floor(Number(task.steps))))
        : 10;
    const dt = Number.isFinite(task.dt) ? Math.max(1e-4, Number(task.dt)) : 0.25;
    const seed = Number.isFinite(task.seed) ? Number(task.seed) : 7;

    const decay = Math.exp(-speed * dt);
    const noiseScale = volatility * Math.sqrt((1 - decay * decay) / (2 * speed));
    const halfLife = Math.log(2) / speed;
    const normal = makeNormal(seed);
    const path: number[] = [rate0];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        done: boolean,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(path, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            rate0,
            mean,
            speed,
            volatility,
            steps,
            dt,
            decay,
            noiseScale,
            halfLife,
            current: path[path.length - 1] ?? rate0,
            average: path.reduce((s, x) => s + x, 0) / path.length,
            path: [...path],
            ...extra,
        },
    });

    yield frame(
        `Start at rate ${rate0}; long-run mean ${mean}, reversion speed ${speed}, volatility ${volatility}.`,
        0,
        false,
    );
    step += 1;
    yield frame(
        `Decay over one step is ${decay.toFixed(6)}; shock scale is ${noiseScale.toFixed(6)}.`,
        1,
        false,
    );
    step += 1;

    for (let i = 0; i < steps; i += 1) {
        const shock = normal();
        yield frame(`Step ${i + 1}: standard normal shock ${shock.toFixed(6)}.`, 2, false);
        step += 1;

        const rate = path[path.length - 1] ?? mean;
        const next = mean + (rate - mean) * decay + noiseScale * shock;
        yield frame(
            `Update: ${mean} + (${rate.toFixed(6)} - ${mean}) x ${decay.toFixed(6)} + ${noiseScale.toFixed(6)} x ${shock.toFixed(6)} = ${next.toFixed(6)}.`,
            3,
            false,
        );
        step += 1;

        path.push(next);
        yield frame(`Append ${next.toFixed(6)}; path now has ${path.length} rates.`, 4, false);
        step += 1;
    }

    const average = path.reduce((s, x) => s + x, 0) / path.length;
    yield frame(
        `Final: path average ${average.toFixed(6)}, half-life ${halfLife.toFixed(6)} years.`,
        5,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Interest rates do not wander like a stock price forever; they are pulled back toward a long-run level. The Vasicek model captures that with a spring: the farther the rate is from the mean, the harder it is pulled back, while random shocks keep nudging it. Because the process is Gaussian and the pull is linear, one step can be simulated exactly rather than approximated.",
        invariants: [
            "With zero volatility the rate converges monotonically toward the long-run mean.",
            "The expected rate after t years is mean + (rate0 - mean) exp(-speed t).",
            "The stationary variance is volatility squared over twice the speed.",
        ],
        correctness:
            "The SDE is a linear Ornstein-Uhlenbeck equation. Applying Ito's lemma to r minus mean times exp(speed t) turns it into a constant-coefficient diffusion, whose solution over a step of length dt is mean plus (r - mean) exp(-speed dt) plus a normal term with variance volatility squared (1 - exp(-2 speed dt)) over twice the speed. The code evaluates exactly that recursion, so each simulated value has the true conditional distribution of the continuous process.",
        complexityRationale:
            "Each step performs a constant number of arithmetic operations and one normal draw, and appends one value, so n steps cost O(n) time and O(n) storage for the path.",
        uses: [
            "Simulating short-rate scenarios for bond and derivative pricing",
            "Calibrating mean-reversion parameters to observed rate history",
            "Building a Gaussian term-structure model as a teaching baseline",
        ],
        references: [
            "Vasicek, An Equilibrium Characterization of the Term Structure, Journal of Financial Economics, 1977",
            "Brigo and Mercurio, Interest Rate Models: Theory and Practice, the Vasicek chapter",
            "Kloeden and Platen, Numerical Solution of Stochastic Differential Equations",
        ],
        workedExample:
            "Start at 5 percent with mean 6 percent, speed 0.3, step 0.25, and zero volatility. The decay is exp(-0.075), about 0.928. After one step the rate is 0.06 + (0.05 - 0.06) times 0.928, about 0.0507. After the half-life of ln 2 over 0.3, about 2.31 years, the gap to the mean has halved.",
    },
    id: "vasicek-short-rate",
    name: "Vasicek Short-Rate Model",
    category: "computational-finance",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        rate0: 0.05,
        mean: 0.06,
        speed: 0.3,
        volatility: 0.01,
        steps: 10,
        dt: 0.25,
        seed: 7,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the starting rate, long-run mean, speed, volatility, and step size",
        "set decay = exp(-speed dt) and noise scale = volatility sqrt((1 - decay^2)/(2 speed))",
        "for each step, draw a standard normal shock",
        "update rate = mean + (rate - mean) decay + noise scale shock",
        "append the updated rate to the path",
        "done: report the path, its average, and the half-life ln(2)/speed",
    ],
};

export default module;
