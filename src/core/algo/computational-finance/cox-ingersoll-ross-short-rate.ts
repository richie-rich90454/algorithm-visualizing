/**
 * cox-ingersoll-ross-short-rate.ts - Cox-Ingersoll-Ross Short Rate
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The CIR model describes an interest rate that mean-reverts while staying
 * nonnegative:
 *
 *   dr = kappa (theta - r) dt + sigma sqrt(r) dW
 *
 * The square-root diffusion shrinks the noise as the rate approaches zero,
 * which is what keeps it from crossing into negative values when the Feller
 * condition 2 kappa theta >= sigma^2 holds. The Euler-Maruyama discretization
 * with full truncation is
 *
 *   r_{t+1} = max(0, r_t + kappa (theta - max(r_t, 0)) dt
 *                    + sigma sqrt(max(r_t, 0)) sqrt(dt) z_t)
 *
 * where z_t is a standard normal draw from a fixed seed, so the path is
 * reproducible. The long-run mean is theta and the stationary variance is
 * sigma^2 theta / (2 kappa).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n steps
 *   Space: O(n) for the path and the shocks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per rate value along the path, labeled with the rate.
 *   - The step being updated is YELLOW (comparing); earlier steps are BLUE
 *     (visited); the rest are idle.
 *   - meta carries the path, the shocks, the running minimum and maximum, and
 *     the Feller flag.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    kappa: number;
    theta: number;
    sigma: number;
    r0: number;
    dt: number;
    steps: number;
    seed: number;
}

const DEFAULT_TASK: Task = {
    kappa: 0.5,
    theta: 0.05,
    sigma: 0.1,
    r0: 0.03,
    dt: 0.25,
    steps: 12,
    seed: 42,
};

/** Mulberry32: a small deterministic uniform generator. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const pick = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(value) ? Math.min(max, Math.max(min, Number(value))) : fallback;
    return {
        kappa: pick(task.kappa, DEFAULT_TASK.kappa, 0.01, 10),
        theta: pick(task.theta, DEFAULT_TASK.theta, 0.001, 1),
        sigma: pick(task.sigma, DEFAULT_TASK.sigma, 0.001, 1),
        r0: pick(task.r0, DEFAULT_TASK.r0, 0, 1),
        dt: pick(task.dt, DEFAULT_TASK.dt, 0.001, 1),
        steps: Math.trunc(pick(task.steps, DEFAULT_TASK.steps, 1, 32)),
        seed: Math.trunc(pick(task.seed, DEFAULT_TASK.seed, 0, 2 ** 31)),
    };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { kappa, theta, sigma, r0, dt, steps, seed } = normalize(input);
    const rand = mulberry32(seed);
    const path: number[] = [r0];
    const shocks: number[] = [];
    let currentStep = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = path.map((rate, index) => {
            let state: EntityState = "unvisited";
            if (index === currentStep) state = "comparing";
            else if (index < currentStep) state = "visited";
            if (currentStep < 0) state = "sorted";
            return {
                id: `rate-${index}`,
                type: "bar",
                label: rate.toFixed(4),
                value: round6(rate),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.max(0, rate) * 1000,
                metadata: { index },
            };
        });
        const values = path;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                kappa,
                theta,
                sigma,
                dt,
                path: values.map(round6),
                shocks: shocks.map(round6),
                min: round6(Math.min(...values)),
                max: round6(Math.max(...values)),
                mean: round6(values.reduce((sum, value) => sum + value, 0) / values.length),
                feller: 2 * kappa * theta >= sigma * sigma,
                ...extra,
            },
        };
    };

    yield frame(
        `Read kappa = ${kappa}, theta = ${theta}, sigma = ${sigma}, r0 = ${r0}, dt = ${dt}, ${steps} step(s).`,
        0,
    );

    const feller = 2 * kappa * theta >= sigma * sigma;
    yield frame(
        `Feller condition 2 kappa theta = ${round6(2 * kappa * theta)} ${feller ? ">=" : "<"} sigma^2 = ${round6(sigma * sigma)}: ${feller ? "the rate stays positive in the true process" : "zero is attainable"}.`,
        1,
        { feller },
    );

    let rate = r0;
    for (let t = 0; t < steps; t += 1) {
        currentStep = t + 1;
        yield frame(`Step ${t + 1} starting from r = ${round6(rate)}.`, 2, { step: t + 1 });

        const positive = Math.max(rate, 0);
        const drift = kappa * (theta - positive) * dt;
        yield frame(`Drift = kappa (theta - r+) dt = ${round6(drift)}.`, 3, {
            step: t + 1,
            drift: round6(drift),
        });

        const u1 = Math.max(rand(), 1e-12);
        const u2 = rand();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        shocks.push(z);
        const diffusion = sigma * Math.sqrt(positive) * Math.sqrt(dt) * z;
        yield frame(
            `Diffusion = sigma sqrt(r+) sqrt(dt) z = ${round6(diffusion)} with z = ${round6(z)}.`,
            4,
            {
                step: t + 1,
                z: round6(z),
                diffusion: round6(diffusion),
            },
        );

        const raw = rate + drift + diffusion;
        rate = Math.max(0, raw);
        yield frame(
            raw < 0
                ? `r = max(0, ${round6(raw)}) = 0: full truncation keeps the rate nonnegative.`
                : `r = ${round6(raw)}, already nonnegative.`,
            5,
            { step: t + 1, raw: round6(raw) },
        );

        path.push(rate);
        yield frame(`Record r = ${round6(rate)} in the path.`, 5, {
            step: t + 1,
            rate: round6(rate),
        });
    }

    currentStep = -1;
    const values = path;
    yield frame(
        `Done: ${values.length} value(s), minimum ${round6(Math.min(...values))}, maximum ${round6(Math.max(...values))}.`,
        6,
        { min: round6(Math.min(...values)), max: round6(Math.max(...values)) },
    );
}

const module: AlgorithmModule = {
    id: "cox-ingersoll-ross-short-rate",
    name: "Cox-Ingersoll-Ross Short Rate",
    category: "computational-finance",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "array",
    run,
    pseudocode: [
        "read kappa, theta, sigma, r0, dt, and the number of steps",
        "check the Feller condition 2 kappa theta >= sigma^2",
        "for each step t",
        "  drift <- kappa (theta - max(r, 0)) dt",
        "  diffusion <- sigma sqrt(max(r, 0)) sqrt(dt) z",
        "  r <- max(0, r + drift + diffusion); record r in the path",
        "done: report the path, its minimum and maximum",
    ],
    education: {
        intuition:
            "Interest rates drift toward a long-run level but are buffeted by noise, and the CIR model makes the noise proportional to the square root of the rate. When the rate is high the fluctuations are large; as it approaches zero the noise fades, so the rate slows down instead of crossing below zero. That single choice distinguishes it from the Gaussian Vasicek model and makes it the standard square-root diffusion for rates and variance.",
        invariants: [
            "Under the Feller condition the true process never reaches zero.",
            "The conditional mean is r_t e^{-kappa t} + theta (1 - e^{-kappa t}), drifting toward theta.",
            "The stationary distribution is a gamma with mean theta and variance sigma^2 theta / (2 kappa).",
            "Full truncation keeps every simulated value nonnegative.",
        ],
        correctness:
            "Euler-Maruyama approximates the stochastic differential equation by freezing drift and diffusion over a short interval, and the strong error shrinks as dt does. The square-root term is evaluated at max(r, 0) and the result clamped, which is the standard full-truncation scheme that preserves nonnegativity without biasing the mean much. The Feller condition follows from comparing the drift pushing up at zero, kappa theta, with the maximal variance of the noise, sigma^2 / 2: when the drift wins, zero is inaccessible. The test recomputes each transition from the reported shock and checks it equals the next path value, verifies nonnegativity, and confirms the reported minimum, maximum, and Feller flag.",
        complexityRationale:
            "Each step draws two uniforms, forms one normal, and does a constant number of arithmetic operations, so n steps cost O(n). The path and the shock sequence each hold n + 1 and n numbers.",
        uses: [
            "Short-rate and term-structure modeling in fixed income",
            "Pricing interest-rate derivatives with affine bond formulas",
            "Stochastic variance models in option pricing (Heston uses a CIR variance)",
            "Credit and intensity modeling where the rate must stay positive",
        ],
        references: [
            "J. Cox, J. Ingersoll, S. Ross, 'A theory of the term structure of interest rates', Econometrica, 1985",
            "O. Vasicek, 'An equilibrium characterization of the term structure', Journal of Financial Economics, 1977",
            "P. Glasserman, Monte Carlo Methods in Financial Engineering, Chapter 3",
            "D. Brigo and F. Mercurio, Interest Rate Models - Theory and Practice, Springer, 2006",
        ],
        workedExample:
            "With kappa = 0.5, theta = 0.05, sigma = 0.1, r0 = 0.03, and dt = 0.25: Feller holds because 2 · 0.5 · 0.05 = 0.05 exceeds 0.01. From r = 0.03 the drift is 0.5 · (0.05 - 0.03) · 0.25 = 0.0025 upward, and a positive shock of z = 1 gives diffusion 0.1 · sqrt(0.03) · 0.5 ≈ 0.0087, so the next rate is about 0.0412. A strongly negative shock would instead push the raw value below zero, and truncation would pin it at 0.",
    },
};

export default module;
