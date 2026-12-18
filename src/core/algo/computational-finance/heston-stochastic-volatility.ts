/**
 * heston-stochastic-volatility.ts - Heston Stochastic Volatility Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Black-Scholes assumes one constant volatility, but real markets smile: the
 * implied vol depends on strike and maturity. Heston lets variance follow its
 * own mean-reverting process correlated with the price:
 *
 *   dS = r S dt + sqrt(v) S dW1
 *   dv = kappa (theta - v) dt + xi sqrt(v) dW2,   corr(dW1, dW2) = rho
 *
 * This module simulates P paths with the full-truncation Euler scheme, drawing
 * two independent normals per path and step and correlating them, then prices
 * a European call as the discounted mean payoff:
 *
 *   price = e^{-rT} · mean max(S_T - K, 0)
 *
 * Negative variance proposals are truncated to zero, which keeps sqrt(v) real.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(paths · steps) for the simulation
 *   Space: O(paths) for the price and variance of every path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per simulated path, labeled with its current price.
 *   - Paths above the strike are GREEN (sorted); the rest stay GRAY.
 *   - meta carries the mean price, the mean variance, and its range.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    s0?: number;
    v0?: number;
    rate?: number;
    kappa?: number;
    theta?: number;
    xi?: number;
    rho?: number;
    maturity?: number;
    steps?: number;
    paths?: number;
    strike?: number;
}

const DEFAULTS = {
    s0: 100,
    v0: 0.04,
    rate: 0.05,
    kappa: 2,
    theta: 0.04,
    xi: 0.3,
    rho: -0.5,
    maturity: 1,
    steps: 12,
    paths: 32,
    strike: 100,
};

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    const number = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(value) ? Math.max(min, Math.min(max, Number(value))) : fallback;
    return {
        s0: number(task.s0, DEFAULTS.s0, 0.01, 100000),
        v0: number(task.v0, DEFAULTS.v0, 0, 4),
        rate: number(task.rate, DEFAULTS.rate, -1, 1),
        kappa: number(task.kappa, DEFAULTS.kappa, 0, 50),
        theta: number(task.theta, DEFAULTS.theta, 0, 4),
        xi: number(task.xi, DEFAULTS.xi, 0, 10),
        rho: number(task.rho, DEFAULTS.rho, -0.999, 0.999),
        maturity: number(task.maturity, DEFAULTS.maturity, 0.01, 10),
        steps: Math.max(1, Math.min(200, Math.floor(number(task.steps, DEFAULTS.steps, 1, 200)))),
        paths: Math.max(1, Math.min(4096, Math.floor(number(task.paths, DEFAULTS.paths, 1, 4096)))),
        strike: number(task.strike, DEFAULTS.strike, 0.01, 100000),
    };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { s0, v0, rate, kappa, theta, xi, rho, maturity, steps, paths, strike } =
        normalize(input);
    const dt = maturity / steps;
    const sqrtDt = Math.sqrt(dt);
    const correlation = Math.sqrt(Math.max(0, 1 - rho * rho));

    const prices = new Array<number>(paths).fill(s0);
    const variances = new Array<number>(paths).fill(v0);

    let rngState = 0x9e3779b9 >>> 0;
    const uniform = (): number => {
        rngState = (Math.imul(1664525, rngState) + 1013904223) >>> 0;
        return (rngState + 1) / 4294967296;
    };
    const normal = (): number => {
        const u1 = uniform();
        const u2 = uniform();
        return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    };

    let currentStep = -1;
    let priceEstimate = 0;
    let meanPayoff = 0;
    let stepNumber = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = prices.map((price, index) => {
            const state: EntityState = price >= strike ? "sorted" : "unvisited";
            return {
                id: `path-${index}`,
                type: "bar" as const,
                label: price.toFixed(1),
                value: price,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: price,
                metadata: { index },
            };
        });
        const meanPrice = prices.reduce((sum, price) => sum + price, 0) / paths;
        const meanVariance = variances.reduce((sum, variance) => sum + variance, 0) / paths;
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                step: currentStep,
                time: round6(Math.max(0, currentStep) * dt),
                paths,
                strike,
                meanPrice: round6(meanPrice),
                meanVariance: round6(meanVariance),
                minVariance: round6(Math.min(...variances)),
                maxVariance: round6(Math.max(...variances)),
                price: round6(priceEstimate),
                ...extra,
            },
        };
    };

    yield frame(
        `Read S0 = ${s0}, v0 = ${v0}, r = ${rate}, kappa = ${kappa}, theta = ${theta}, xi = ${xi}, rho = ${rho}, T = ${maturity}, ${steps} step(s), ${paths} path(s), strike ${strike}.`,
        0,
    );
    yield frame(`Initialize ${paths} path(s) with price ${s0} and variance ${v0}.`, 1);

    for (let t = 0; t < steps; t += 1) {
        currentStep = t;
        yield frame(`Time step ${t} of ${steps}.`, 2, { step: t });

        const zVariance = new Array<number>(paths);
        const zPrice = new Array<number>(paths);
        for (let p = 0; p < paths; p += 1) {
            zVariance[p] = normal();
            zPrice[p] = normal();
        }
        yield frame(`Draw two independent standard normals for each of the ${paths} path(s).`, 3, {
            step: t,
        });

        for (let p = 0; p < paths; p += 1) {
            zPrice[p] = rho * (zVariance[p] as number) + correlation * (zPrice[p] as number);
        }
        yield frame(`Correlate the price shock with the variance shock at rho = ${rho}.`, 4, {
            step: t,
        });

        const varianceUsed = new Array<number>(paths);
        for (let p = 0; p < paths; p += 1) {
            const positive = Math.max(0, variances[p] as number);
            varianceUsed[p] = positive;
            const next =
                positive +
                kappa * (theta - positive) * dt +
                xi * Math.sqrt(positive) * sqrtDt * (zVariance[p] as number);
            variances[p] = Math.max(0, next);
        }
        yield frame(
            `Update variance with full truncation; it now ranges over [${round6(Math.min(...variances))}, ${round6(Math.max(...variances))}].`,
            5,
            { step: t },
        );

        for (let p = 0; p < paths; p += 1) {
            const variance = varianceUsed[p] as number;
            const growth = Math.exp(
                (rate - 0.5 * variance) * dt + Math.sqrt(variance) * sqrtDt * (zPrice[p] as number),
            );
            prices[p] = (prices[p] as number) * growth;
        }
        yield frame(
            `Advance every price by its log-normal increment; mean price ${round6(prices.reduce((a, b) => a + b, 0) / paths)}.`,
            5,
            {
                step: t,
                meanPrice: round6(prices.reduce((a, b) => a + b, 0) / paths),
            },
        );
    }

    meanPayoff = prices.reduce((sum, price) => sum + Math.max(0, price - strike), 0) / paths;
    priceEstimate = Math.exp(-rate * maturity) * meanPayoff;
    yield frame(
        `Average payoff max(S_T - ${strike}, 0) is ${round6(meanPayoff)}; discounting by e^{-${rate}·${maturity}} is next.`,
        6,
        { meanPayoff: round6(meanPayoff) },
    );

    yield frame(`Done: estimated call price ${round6(priceEstimate)} from ${paths} path(s).`, 7, {
        price: round6(priceEstimate),
        meanPayoff: round6(meanPayoff),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A single volatility cannot explain why out-of-the-money options trade at different implied vols. Heston makes variance a random process that drifts back to a long-run level and is jittered by its own noise, correlated with the price. When the price drops, variance tends to rise (rho negative), which fattens the left tail. Averaging many simulated payoffs gives the option value.",
        invariants: [
            "Every variance stays nonnegative because it is truncated after each Euler step.",
            "Each path's price remains positive because it is updated multiplicatively.",
            "With xi = 0 and v0 = theta the variance is constant, so the model reduces to geometric Brownian motion.",
            "The estimated price lies between zero and the current stock price.",
        ],
        correctness:
            "The full-truncation scheme is a consistent discretization of the Heston stochastic differential equations: as dt shrinks, the Euler updates converge to the continuous process in the mean-square sense. Each simulated terminal price is one draw from the risk-neutral distribution, so the sample mean of the discounted payoff is an unbiased estimator of the option price, and the law of large numbers makes it concentrate around the true value as the number of paths grows.",
        complexityRationale:
            "Each of the paths is advanced through each of the time steps with a constant amount of arithmetic, so the simulation is O(paths · steps). Storing the current price and variance of every path, plus the frames, costs O(paths) per snapshot.",
        uses: [
            "Pricing European and exotic options with a volatility smile",
            "Calibrating model parameters to market implied volatilities",
            "Risk management of variance-sensitive portfolios",
            "Generating correlated price and volatility scenarios",
        ],
        references: [
            "S. L. Heston, A closed-form solution for options with stochastic volatility, Review of Financial Studies, 1993",
            "P. Glasserman, Monte Carlo Methods in Financial Engineering, Springer, 2004",
            "J. Gatheral, The Volatility Surface, Wiley, 2006",
        ],
        workedExample:
            "With S0 = 100, v0 = theta = 0.04, xi = 0, and rho = 0, the variance never changes, so the price is geometric Brownian motion with volatility 0.2. The simulated average payoff, discounted at 5 percent, then lands near the Black-Scholes value of the 100-strike call, which is about 10.45 for a one-year maturity.",
    },
    id: "heston-stochastic-volatility",
    name: "Heston Stochastic Volatility",
    category: "computational-finance",
    complexity: { time: "O(paths · steps)", space: "O(paths)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "read S0, v0, r, kappa, theta, xi, rho, T, steps, paths, and the strike K",
        "initialize every path with price S0 and variance v0",
        "for each time step",
        "  draw independent normals z_v and z_s for every path",
        "  correlate them: z_s <- rho·z_v + sqrt(1 - rho^2)·z_s",
        "  update variance: v <- max(0, v + kappa(theta - v)dt + xi sqrt(v) sqrt(dt) z_v);   update price: S <- S · exp((r - v/2)dt + sqrt(v) sqrt(dt) z_s)",
        "estimate the price as e^{-rT} times the mean payoff max(S_T - K, 0)",
        "done: report the estimated price and the mean terminal statistics",
    ],
};

export default module;
