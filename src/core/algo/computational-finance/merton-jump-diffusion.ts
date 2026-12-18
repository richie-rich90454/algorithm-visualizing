/**
 * merton-jump-diffusion.ts - Merton Jump-Diffusion Option Pricing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Merton's model adds a compound Poisson jump to geometric Brownian motion:
 *
 *   dS/S = (mu - lambda k) dt + sigma dW + (J - 1) dN
 *
 * where log J is normal with mean muJ and standard deviation sigmaJ, and
 * k = E[J - 1]. Conditioning on the number of jumps n over [0, T] turns the
 * price into an infinite mixture of Black-Scholes prices: with n jumps the
 * variance is sigma^2 + n sigmaJ^2 / T and the rate shifts by the jump drift.
 * The Poisson weight of n is exp(-lambda T) (lambda T)^n / n!. Summing the
 * weighted terms until the weights vanish gives the European call price.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) for N Poisson terms, each O(1) after the Black-Scholes O(1)
 *   Space: O(N) for the stored weights, volatilities, and contributions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each bar is one Poisson term's contribution to the price.
 *   - The term being evaluated is YELLOW (comparing); earlier terms are GREEN
 *     (sorted); terms not yet reached stay GRAY (idle).
 *   - meta carries the weights, the per-term Black-Scholes values, the
 *     cumulative price, the jump compensator, and the effective parameters.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    spot?: number;
    strike?: number;
    time?: number;
    rate?: number;
    volatility?: number;
    jumpIntensity?: number;
    jumpMean?: number;
    jumpVolatility?: number;
}

const DEFAULTS = {
    spot: 100,
    strike: 100,
    time: 1,
    rate: 0.05,
    volatility: 0.2,
    jumpIntensity: 0.5,
    jumpMean: -0.1,
    jumpVolatility: 0.15,
};

const MAX_TERMS = 16;
const EPSILON = 1e-10;

function readNumber(value: unknown, fallback: number, min: number, max: number): number {
    return Number.isFinite(value) ? Math.max(min, Math.min(max, Number(value))) : fallback;
}

function normalize(input: unknown): typeof DEFAULTS {
    const task = (input as Task | null) ?? {};
    return {
        spot: readNumber(task.spot, DEFAULTS.spot, 1, 1e6),
        strike: readNumber(task.strike, DEFAULTS.strike, 1, 1e6),
        time: readNumber(task.time, DEFAULTS.time, 0.01, 30),
        rate: readNumber(task.rate, DEFAULTS.rate, -0.5, 0.5),
        volatility: readNumber(task.volatility, DEFAULTS.volatility, 0.001, 3),
        jumpIntensity: readNumber(task.jumpIntensity, DEFAULTS.jumpIntensity, 0, 20),
        jumpMean: readNumber(task.jumpMean, DEFAULTS.jumpMean, -2, 2),
        jumpVolatility: readNumber(task.jumpVolatility, DEFAULTS.jumpVolatility, 0, 2),
    };
}

/** Standard normal CDF via the Abramowitz-Stegun erf approximation (7.1.26). */
function normalCdf(z: number): number {
    const x = Math.abs(z) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * x);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    const erf = 1 - poly * Math.exp(-x * x);
    return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

function blackScholesCall(
    spot: number,
    strike: number,
    time: number,
    rate: number,
    volatility: number,
): number {
    const root = volatility * Math.sqrt(time);
    if (root <= 0) return Math.max(0, spot - strike * Math.exp(-rate * time));
    const d1 = (Math.log(spot / strike) + (rate + 0.5 * volatility * volatility) * time) / root;
    const d2 = d1 - root;
    return spot * normalCdf(d1) - strike * Math.exp(-rate * time) * normalCdf(d2);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { spot, strike, time, rate, volatility, jumpIntensity, jumpMean, jumpVolatility } =
        normalize(input);
    const lambdaT = jumpIntensity * time;
    const compensator = Math.exp(jumpMean + 0.5 * jumpVolatility * jumpVolatility) - 1;
    const drift = rate - jumpIntensity * compensator;

    const weights: number[] = [];
    const volatilities: number[] = [];
    const rates: number[] = [];
    const bsValues: number[] = [];
    const contributions: number[] = [];
    const cumulative: number[] = [];
    let price = 0;
    let currentN = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: MAX_TERMS }, (_, index) => {
            const value = contributions[index] ?? 0;
            let state: EntityState = "idle";
            if (index === currentN) state = "comparing";
            else if (index < currentN) state = "sorted";
            return {
                id: `bar-${index}`,
                type: "bar",
                label: contributions[index] === undefined ? "" : value.toFixed(4),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, weight: weights[index] ?? 0, contribution: value },
            };
        });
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
                time,
                rate,
                volatility,
                jumpIntensity,
                jumpMean,
                jumpVolatility,
                lambdaT,
                compensator,
                drift,
                weights: [...weights],
                volatilities: [...volatilities],
                rates: [...rates],
                bsValues: [...bsValues],
                contributions: [...contributions],
                cumulative: [...cumulative],
                price,
                termCount: contributions.length,
                ...extra,
            },
        };
    };

    yield frame(
        `Spot ${spot}, strike ${strike}, T ${time}, r ${rate}, sigma ${volatility}; jumps lambda ${jumpIntensity}, muJ ${jumpMean}, sigmaJ ${jumpVolatility}.`,
        0,
    );
    yield frame(`Jump compensator k = exp(muJ + sigmaJ^2 / 2) - 1 = ${compensator.toFixed(6)}.`, 1);
    yield frame(`Risk-neutral drift adjustment r - lambda k = ${drift.toFixed(6)}.`, 2);

    let weight = Math.exp(-lambdaT);
    for (let n = 0; n < MAX_TERMS; n += 1) {
        currentN = n;
        if (n > 0) weight = (weights[n - 1]! * lambdaT) / n;
        weights.push(weight);
        yield frame(`Term n = ${n}: Poisson weight ${weight.toExponential(4)}.`, 3, { n });

        const variance = volatility * volatility + (n * jumpVolatility * jumpVolatility) / time;
        const sigmaN = Math.sqrt(variance);
        volatilities.push(sigmaN);
        yield frame(
            `Effective volatility sigma_${n} = sqrt(sigma^2 + n sigmaJ^2 / T) = ${sigmaN.toFixed(6)}.`,
            4,
            { n },
        );

        const rateN = drift + (n * (jumpMean + 0.5 * jumpVolatility * jumpVolatility)) / time;
        rates.push(rateN);
        yield frame(
            `Effective rate r_${n} = r - lambda k + n (muJ + sigmaJ^2 / 2) / T = ${rateN.toFixed(6)}.`,
            5,
            { n },
        );

        const bs = blackScholesCall(spot, strike, time, rateN, sigmaN);
        bsValues.push(bs);
        const term = weight * bs;
        contributions.push(term);
        price += term;
        cumulative.push(price);
        yield frame(
            `Add weight ${weight.toExponential(3)} x Black-Scholes ${bs.toFixed(4)} = ${term.toFixed(4)}; price ${price.toFixed(4)}.`,
            6,
            { n, term, bs },
        );

        const truncated = n >= Math.ceil(lambdaT) && weight < EPSILON;
        yield frame(
            truncated
                ? `Weight ${weight.toExponential(3)} is below epsilon ${EPSILON}; truncate the series.`
                : `Weight ${weight.toExponential(3)} is still significant; take another term.`,
            6,
            { n, truncated },
        );
        if (truncated) break;
    }

    currentN = -1;
    yield frame(
        `Done: European call price ${price.toFixed(6)} from ${contributions.length} Poisson term(s).`,
        7,
        {
            price,
        },
    );
}

const module: AlgorithmModule = {
    id: "merton-jump-diffusion",
    name: "Merton Jump-Diffusion Pricing",
    category: "computational-finance",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "read S, K, T, r, sigma, jump intensity lambda, jump mean muJ, jump sd sigmaJ",
        "set k = exp(muJ + sigmaJ^2 / 2) - 1",
        "set the drift adjustment r - lambda * k",
        "for n = 0, 1, 2, ...",
        "set sigma_n^2 = sigma^2 + n * sigmaJ^2 / T",
        "set r_n = r - lambda * k + n * (muJ + sigmaJ^2 / 2) / T",
        "add weight_n * black-scholes(S, K, T, r_n, sigma_n) to the price; stop when the Poisson weight is below epsilon",
        "done: return the summed call price",
    ],
    education: {
        intuition:
            "Most of the time a stock price wiggles like Brownian motion, but occasionally it gaps. Merton's trick is to condition on how many gaps happened: given n jumps, the price is still lognormal, just with a larger variance and a shifted drift, so it is priced by Black-Scholes. Averaging those prices over the Poisson distribution of n gives the full answer.",
        invariants: [
            "The Poisson weights are nonnegative and sum to one in the limit.",
            "Each term is a probability times a valid Black-Scholes price, so it is nonnegative.",
            "The cumulative price is nondecreasing in the number of terms.",
            "With zero jump intensity the n = 0 term is the plain Black-Scholes price.",
        ],
        correctness:
            "Condition on N(T) = n, the number of jumps. Between jumps the process is geometric Brownian motion, and the n jump sizes are independent normals, so log S_T given n is normal with variance sigma^2 T + n sigmaJ^2 and mean log S_0 + (r - lambda k - sigma^2/2) T + n muJ + n sigmaJ^2/2. Rewriting that mean as log S_0 + (r_n - sigma_n^2/2) T identifies a Black-Scholes price with rate r_n and volatility sigma_n. The law of total expectation then gives the price as the weighted sum, and the tail is bounded by the Poisson tail times the maximum price, so truncating when the weights are negligible is accurate.",
        complexityRationale:
            "Each term costs a constant number of operations: one weight update, one square root, and one normal CDF pair. With N terms the total is O(N), and storing each term's parameters for the visualization is O(N) space.",
        uses: [
            "Pricing short-dated options on assets that gap on news",
            "Calibrating implied volatility smiles that pure Black-Scholes cannot fit",
            "Modeling credit and operational losses with rare large events",
        ],
        references: [
            "R. Merton, 'Option Pricing when Underlying Stock Returns are Discontinuous', Journal of Financial Economics, 1976",
            "S. Shreve, Stochastic Calculus for Finance II, Chapter 11",
            "Cont and Tankov, Financial modeling with Jump Processes",
        ],
        workedExample:
            "With S = K = 100, T = 1, r = 0.05, sigma = 0.2, lambda = 0.5, muJ = -0.1, sigmaJ = 0.15, the compensator is about -0.085 and the drift adjustment about 0.092. The n = 0 term is the Black-Scholes price at those parameters times e^{-0.5}, and the n = 1 and n = 2 terms add smaller corrections with higher effective volatility, converging to about 11.4.",
    },
};

export default module;
