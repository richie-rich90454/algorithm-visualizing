/**
 * asian-option-pricing.ts - Asian Option Pricing by Monte Carlo
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An Asian option pays off on the average price of the underlying instead of
 * a single final price, which smooths the payoff and makes it cheaper than a
 * vanilla option. Under geometric Brownian motion the arithmetic average has
 * no closed form, so the price is estimated from M simulated paths:
 *
 *   A_m = mean(S_0, ..., S_N)         arithmetic average of path m
 *   G_m = exp(mean(ln S_0, ..., ln S_N))  geometric average of path m
 *   price = e^(-rT) * mean( max(A_m - K, 0) )
 *
 * The geometric average is log-normal, so its option price is exact. That
 * exact price becomes a control variate: subtracting the known error of the
 * geometric estimate, scaled by the optimal beta, lowers the variance of the
 * arithmetic estimate without changing its expectation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(M * N) for M paths of N steps
 *   Space: O(M) for the per-path payoffs used by the control variate
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per simulated path, showing the running Monte Carlo price.
 *   - The newest bar is YELLOW (comparing); earlier bars are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    spot?: number;
    strike?: number;
    rate?: number;
    volatility?: number;
    timeToMaturity?: number;
    steps?: number;
    paths?: number;
    seed?: number;
}

const DEFAULTS: Required<Task> = {
    spot: 100,
    strike: 100,
    rate: 0.05,
    volatility: 0.2,
    timeToMaturity: 1,
    steps: 12,
    paths: 96,
    seed: 7,
};

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    const number = (value: unknown, fallback: number, low: number, high: number): number =>
        Number.isFinite(value) ? Math.max(low, Math.min(high, Number(value))) : fallback;
    return {
        spot: number(task.spot, DEFAULTS.spot, 1, 10000),
        strike: number(task.strike, DEFAULTS.strike, 0.01, 10000),
        rate: number(task.rate, DEFAULTS.rate, -0.5, 0.5),
        volatility: number(task.volatility, DEFAULTS.volatility, 0.001, 2),
        timeToMaturity: number(task.timeToMaturity, DEFAULTS.timeToMaturity, 0.01, 10),
        steps: Math.floor(number(task.steps, DEFAULTS.steps, 1, 60)),
        paths: Math.floor(number(task.paths, DEFAULTS.paths, 8, 256)),
        seed: Math.floor(number(task.seed, DEFAULTS.seed, 0, 2 ** 31 - 1)),
    };
}

/** Standard normal CDF by the Maclaurin series for erf. */
export function normalCdf(x: number): number {
    if (x > 6) return 1;
    if (x < -6) return 0;
    const z = x / Math.SQRT2;
    let term = z;
    let sum = z;
    for (let n = 1; n < 80; n += 1) {
        term *= (-z * z * (2 * n - 1)) / (n * (2 * n + 1));
        sum += term;
        if (Math.abs(term) < 1e-18) break;
    }
    return 0.5 * (1 + (2 / Math.sqrt(Math.PI)) * sum);
}

/** Exact price of a discretely monitored geometric-average Asian call. */
export function geometricAsianCall(
    spot: number,
    strike: number,
    rate: number,
    volatility: number,
    timeToMaturity: number,
    steps: number,
): number {
    const dt = timeToMaturity / steps;
    const count = steps + 1;
    let meanTime = 0;
    let varianceSum = 0;
    for (let i = 0; i < count; i += 1) {
        meanTime += i * dt;
        for (let j = 0; j < count; j += 1) varianceSum += Math.min(i, j) * dt;
    }
    meanTime /= count;
    const varianceLog = (volatility * volatility * varianceSum) / (count * count);
    const meanLog = Math.log(spot) + (rate - (volatility * volatility) / 2) * meanTime;
    const expected = Math.exp(meanLog + varianceLog / 2);
    const root = Math.sqrt(varianceLog);
    const d1 = (meanLog - Math.log(strike) + varianceLog) / root;
    const d2 = d1 - root;
    return Math.exp(-rate * timeToMaturity) * (expected * normalCdf(d1) - strike * normalCdf(d2));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { spot, strike, rate, volatility, timeToMaturity, steps, paths, seed } = normalize(input);
    const dt = timeToMaturity / steps;
    const sqrtDt = Math.sqrt(dt);

    let state = seed >>> 0;
    const nextUniform = (): number => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return (state + 0.5) / 4294967296;
    };
    let spare: number | null = null;
    const nextNormal = (): number => {
        if (spare !== null) {
            const value = spare;
            spare = null;
            return value;
        }
        const u1 = Math.max(1e-12, nextUniform());
        const u2 = nextUniform();
        const radius = Math.sqrt(-2 * Math.log(u1));
        const angle = 2 * Math.PI * u2;
        spare = radius * Math.sin(angle);
        return radius * Math.cos(angle);
    };

    const callPayoffs: number[] = [];
    const putPayoffs: number[] = [];
    const geometricPayoffs: number[] = [];
    const runningPrice: number[] = [];
    let sumCall = 0;
    let sumPut = 0;
    let sumGeometric = 0;
    let sumArithmetic = 0;
    let pathSumSquares = 0;
    let active = -1;
    let step = 0;

    const discount = Math.exp(-rate * timeToMaturity);
    const expectedMeanArithmetic =
        (spot / (steps + 1)) *
        Array.from({ length: steps + 1 }, (_, i) => Math.exp(rate * i * dt)).reduce(
            (a, b) => a + b,
            0,
        );
    const exactGeometric = geometricAsianCall(
        spot,
        strike,
        rate,
        volatility,
        timeToMaturity,
        steps,
    );

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: paths }, (_, index) => {
            let entityState: EntityState = "idle";
            if (index <= active) entityState = index === active ? "comparing" : "sorted";
            const value = runningPrice[index] ?? 0;
            return {
                id: `path-${index}`,
                type: "bar",
                label: index < runningPrice.length ? value.toFixed(3) : "",
                value,
                state: entityState,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: { index },
            };
        });
        const arithmeticPrice =
            callPayoffs.length > 0 ? (discount * sumCall) / callPayoffs.length : 0;
        const geometricPrice =
            geometricPayoffs.length > 0 ? (discount * sumGeometric) / geometricPayoffs.length : 0;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                spot,
                strike,
                rate,
                volatility,
                steps,
                paths,
                dt,
                callPayoffs: callPayoffs.slice(),
                putPayoffs: putPayoffs.slice(),
                geometricPayoffs: geometricPayoffs.slice(),
                arithmeticPrice,
                geometricPrice,
                exactGeometric,
                meanArithmetic: callPayoffs.length > 0 ? sumArithmetic / callPayoffs.length : 0,
                expectedMeanArithmetic,
                pathSumSquares,
                runningPrice: runningPrice.slice(),
                ...extra,
            },
        };
    };

    yield frame(
        `Simulate ${paths} paths of ${steps + 1} prices for a ${strike} strike Asian call on a ${spot} asset.`,
        0,
    );
    yield frame(`Step size dt = ${dt.toFixed(6)}; every running sum starts at zero.`, 1);

    for (let m = 0; m < paths; m += 1) {
        active = m;
        yield frame(`Path ${m + 1} of ${paths}: begin.`, 2);

        const normals: number[] = [];
        for (let t = 0; t < steps; t += 1) normals.push(nextNormal());
        yield frame(`Draw ${steps} standard normal(s) from the seeded stream.`, 3, {
            path: m,
            firstNormal: Number((normals[0] ?? 0).toFixed(6)),
        });

        let price = spot;
        let arithmeticSum = price;
        let logSum = Math.log(price);
        for (let t = 0; t < steps; t += 1) {
            price *= Math.exp(
                (rate - (volatility * volatility) / 2) * dt +
                    volatility * sqrtDt * (normals[t] as number),
            );
            arithmeticSum += price;
            logSum += Math.log(price);
        }
        const arithmeticAverage = arithmeticSum / (steps + 1);
        const geometricAverage = Math.exp(logSum / (steps + 1));
        yield frame(
            `Path ${m + 1} ends at ${price.toFixed(4)}; arithmetic average ${arithmeticAverage.toFixed(4)}, geometric ${geometricAverage.toFixed(4)}.`,
            4,
            { path: m, arithmeticAverage, geometricAverage },
        );

        const call = Math.max(arithmeticAverage - strike, 0);
        const put = Math.max(strike - arithmeticAverage, 0);
        const geometricCall = Math.max(geometricAverage - strike, 0);
        yield frame(
            `Payoffs: call ${call.toFixed(4)}, put ${put.toFixed(4)}, geometric call ${geometricCall.toFixed(4)}.`,
            5,
            { path: m },
        );

        callPayoffs.push(call);
        putPayoffs.push(put);
        geometricPayoffs.push(geometricCall);
        sumCall += call;
        sumPut += put;
        sumGeometric += geometricCall;
        sumArithmetic += arithmeticAverage;
        pathSumSquares += call * call;
        runningPrice.push((discount * sumCall) / callPayoffs.length);
        yield frame(
            `Running arithmetic estimate after ${callPayoffs.length} path(s): ${runningPrice[callPayoffs.length - 1]?.toFixed(4)}.`,
            5,
        );
    }

    const arithmeticPrice = (discount * sumCall) / paths;
    const standardError = (() => {
        const mean = arithmeticPrice;
        const variance = pathSumSquares / paths - (sumCall / paths) * (sumCall / paths);
        return discount * Math.sqrt(Math.max(0, variance) / paths);
    })();
    yield frame(
        `Monte Carlo arithmetic price = e^(-rT) * mean(call) = ${arithmeticPrice.toFixed(6)} with standard error ${standardError.toFixed(6)}.`,
        6,
        { standardError },
    );

    yield frame(
        `Geometric exact price = ${exactGeometric.toFixed(6)}; Monte Carlo geometric estimate = ${((discount * sumGeometric) / paths).toFixed(6)}.`,
        7,
        { geometricMonteCarlo: (discount * sumGeometric) / paths },
    );

    const geometricMC = (discount * sumGeometric) / paths;
    let covariance = 0;
    let varianceGeometric = 0;
    const meanCall = sumCall / paths;
    const meanGeometric = sumGeometric / paths;
    for (let m = 0; m < paths; m += 1) {
        const dc = (callPayoffs[m] as number) - meanCall;
        const dg = (geometricPayoffs[m] as number) - meanGeometric;
        covariance += dc * dg;
        varianceGeometric += dg * dg;
    }
    const beta = varianceGeometric > 0 ? covariance / varianceGeometric : 0;
    const controlVariate = arithmeticPrice - beta * (geometricMC - exactGeometric);
    yield frame(
        `beta = ${beta.toFixed(4)}; control-variate price = ${controlVariate.toFixed(6)}.`,
        8,
        { beta, controlVariate },
    );

    yield frame(
        `Done: Asian call price ${arithmeticPrice.toFixed(6)}, control variate ${controlVariate.toFixed(6)}.`,
        9,
        { arithmeticPrice, controlVariate, standardError, beta, geometricMC, exactGeometric },
    );
}

const module: AlgorithmModule = {
    id: "asian-option-pricing",
    name: "Asian Option Pricing (Monte Carlo)",
    category: "computational-finance",
    complexity: { time: "O(M*N)", space: "O(M)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "input: S0, K, r, sigma, T, steps N, paths M, seed",
        "dt = T / N; initialize every running sum",
        "for each path m = 1..M",
        "   draw N standard normals from the seeded stream",
        "   grow S_t = S_{t-1} exp((r - sigma^2/2) dt + sigma sqrt(dt) Z_t)",
        "   A_m = mean(S_0..S_N); G_m = exp(mean(ln S_0..ln S_N)); accumulate the arithmetic and geometric call payoffs",
        "price = e^(-rT) * mean(arithmetic payoff)",
        "exact geometric price from the log-normal mean and variance",
        "beta = cov(geo, arith) / var(geo); price_cv = price - beta (geoMC - geoExact)",
        "done: report the price, the standard error, and the control-variate estimate",
    ],
    education: {
        intuition:
            "Averaging prices over the life of the option removes much of the luck of the final day, so an Asian option is worth less than a vanilla one and its payoff is easier to estimate. Monte Carlo draws whole price paths, averages each one, and discounts the average payoff. The geometric average is special because its logarithm is normal, giving an exact price that can be used to correct the noisy arithmetic estimate.",
        invariants: [
            "Every simulated price is positive because it is built from exponentials.",
            "The arithmetic average is at least the geometric average on every path.",
            "The discounted call minus put equals the discounted average minus the strike on every path.",
            "The control variate keeps the expectation of the arithmetic estimate while shrinking its variance.",
        ],
        correctness:
            "Each path is a discretized geometric Brownian motion, whose log-increments are independent normals with mean (r - sigma^2/2) dt and variance sigma^2 dt, so the simulated paths have the risk-neutral law. The arithmetic estimator is the sample mean of the discounted payoff and is therefore unbiased for its price. The geometric average of a path is log-normal: its log has mean ln S0 + (r - sigma^2/2) times the average time and variance sigma^2 times the average pairwise minimum of the monitoring times, which yields the exact call price by the Black-Scholes formula applied to that log-normal. Since the control variate subtracts beta times a zero-mean estimation error, it remains unbiased, and the optimal beta is the covariance over the variance.",
        complexityRationale:
            "Each of the M paths generates N normals and N price updates, so the simulation is O(M N). One payoff per path is kept for the control variate, and each frame's bar array holds M values, so space is O(M).",
        uses: [
            "Pricing average-rate options in commodity and foreign-exchange markets",
            "Risk management of averaging derivatives",
            "A template for control-variate variance reduction",
        ],
        references: [
            "A. Kemna, A. Vorst, A Pricing Method for Options Based on Average Asset Values, Journal of Banking and Finance, 1990",
            "P. Glasserman, Monte Carlo Methods in Financial Engineering, Springer, 2003",
            "J. Hull, Options, Futures, and Other Derivatives, chapters on exotic options",
        ],
        workedExample:
            "With S0 = 100, K = 100, r = 5 percent, sigma = 20 percent, one year and twelve steps, the geometric exact price is a bit below the vanilla Black-Scholes value because averaging lowers the effective volatility. The arithmetic price is slightly higher than the geometric one on the same paths, and the control-variate estimate sits close to the arithmetic estimate with a visibly smaller standard error.",
    },
};

export default module;
