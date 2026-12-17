/**
 * sabr-volatility-model.ts - SABR Implied Volatility
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SABR models the forward F and its volatility alpha as correlated diffusions
 *
 *   dF = alpha F^beta dW1,   dalpha = nu alpha dW2,   corr(dW1, dW2) = rho
 *
 * which reproduces the leverage smile (beta), the skew (rho), and the smile
 * curvature (nu). Hagan's asymptotic expansion gives the Black implied
 * volatility in closed form. With logFK = ln(F/K) and
 *
 *   z = (nu / alpha) (FK)^((1 - beta)/2) logFK
 *   x = ln((sqrt(1 - 2 rho z + z^2) + z - rho) / (1 - rho))
 *
 * the implied volatility is
 *
 *   sigma = alpha / ((FK)^((1-beta)/2) (1 + a1 logFK^2 + a2 logFK^4))
 *           * (z / x)
 *           * (1 + T ((1-beta)^2 alpha^2 / (24 (FK)^(1-beta))
 *                     + rho beta nu alpha / (4 (FK)^((1-beta)/2))
 *                     + (2 - 3 rho^2) nu^2 / 24))
 *
 * where a1 = (1-beta)^2/24 and a2 = (1-beta)^4/1920. As K approaches F both
 * z and x vanish; their ratio tends to 1, which the module handles with the
 * first-order series z/x = 1 + rho z / 2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k strikes
 *   Space: O(k) for the smile curve
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per strike, height equal to the implied volatility.
 *   - The strike being priced is YELLOW (comparing); finished ones GREEN.
 *   - The at-the-money strike is PURPLE (pivot) in the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With rho = 0 the smile is symmetric under K <-> F^2 / K.
 *   - With beta = 1 and nu = 0 the implied volatility is the constant alpha.
 *   - The at-the-money value matches the closed-form expansion at K = F.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    forward: number;
    strikes: number[];
    alpha: number;
    beta: number;
    rho: number;
    nu: number;
    maturity: number;
}

const DEFAULT_TASK: Task = {
    forward: 100,
    strikes: [80, 85, 90, 95, 100, 105, 110, 115, 120],
    alpha: 0.2,
    beta: 0.5,
    rho: -0.3,
    nu: 0.4,
    maturity: 1,
};

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const clamp = (value: unknown, low: number, high: number, fallback: number): number =>
        Number.isFinite(value) ? Math.min(high, Math.max(low, Number(value))) : fallback;
    const strikes = Array.isArray(task.strikes)
        ? task.strikes
              .map((strike) => Number(strike))
              .filter((strike) => Number.isFinite(strike) && strike > 0)
              .slice(0, 16)
        : [];
    return {
        forward: clamp(task.forward, 1, 10000, DEFAULT_TASK.forward),
        strikes: strikes.length > 0 ? strikes : [...DEFAULT_TASK.strikes],
        alpha: clamp(task.alpha, 1e-4, 5, DEFAULT_TASK.alpha),
        beta: clamp(task.beta, 0, 1, DEFAULT_TASK.beta),
        rho: clamp(task.rho, -0.999, 0.999, DEFAULT_TASK.rho),
        nu: clamp(task.nu, 0, 5, DEFAULT_TASK.nu),
        maturity: clamp(task.maturity, 0.01, 30, DEFAULT_TASK.maturity),
    };
}

interface Step {
    z: number;
    x: number;
    ratio: number;
    leading: number;
    logFactor: number;
    correction: number;
    volatility: number;
}

function priceStrike(task: Task, strike: number): Step {
    const { forward, alpha, beta, rho, nu, maturity } = task;
    const oneMinusBeta = 1 - beta;
    const fk = forward * strike;
    const logFK = Math.log(forward / strike);
    const z = (nu / alpha) * fk ** (oneMinusBeta / 2) * logFK;
    const discriminant = Math.max(1e-12, 1 - 2 * rho * z + z * z);
    const x = Math.log((Math.sqrt(discriminant) + z - rho) / (1 - rho));
    const ratio = Math.abs(z) < 1e-4 ? 1 + (rho * z) / 2 : z / x;
    const logFactor =
        1 + (oneMinusBeta ** 2 / 24) * logFK ** 2 + (oneMinusBeta ** 4 / 1920) * logFK ** 4;
    const leading = alpha / (fk ** (oneMinusBeta / 2) * logFactor);
    const correction =
        1 +
        maturity *
            ((oneMinusBeta ** 2 * alpha ** 2) / (24 * fk ** oneMinusBeta) +
                (rho * beta * nu * alpha) / (4 * fk ** (oneMinusBeta / 2)) +
                ((2 - 3 * rho ** 2) / 24) * nu ** 2);
    return {
        z,
        x,
        ratio,
        leading,
        logFactor,
        correction,
        volatility: Math.max(1e-6, leading * ratio * correction),
    };
}

function makeBars(
    strikes: number[],
    vols: number[],
    current: number,
    atm: number,
    done: boolean,
): VisualEntity[] {
    return strikes.map((strike, index) => {
        const value = vols[index] ?? 0;
        let state: EntityState = "idle";
        if (done) state = index === atm ? "pivot" : "sorted";
        else if (index === current) state = "comparing";
        else if (index < current) state = "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: value.toFixed(4),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: value,
            metadata: { index, strike },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const { forward, strikes } = task;
    const vols = new Array<number>(strikes.length).fill(0);
    const atm = strikes.reduce(
        (best, strike, index) =>
            Math.abs(strike - forward) < Math.abs((strikes[best] as number) - forward)
                ? index
                : best,
        0,
    );
    let step = 0;

    const frame = (
        description: string,
        line: number,
        current: number,
        done = false,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(strikes, vols, current, atm, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            forward,
            strikes: [...strikes],
            vols: vols.map((value) => Number(value.toFixed(8))),
            atmIndex: atm,
            alpha: task.alpha,
            beta: task.beta,
            rho: task.rho,
            nu: task.nu,
            maturity: task.maturity,
            ...extra,
        },
    });

    yield frame(
        `Read the forward ${forward}, ${strikes.length} strike(s), and the SABR parameters.`,
        0,
        -1,
    );

    for (let index = 0; index < strikes.length; index += 1) {
        const strike = strikes[index] as number;
        yield frame(`Price strike ${strike}.`, 1, index, false, { index, strike });
        const stepValue = priceStrike(task, strike);
        yield frame(
            `z = (nu/alpha) (FK)^((1-beta)/2) ln(F/K) = ${stepValue.z.toFixed(6)}.`,
            2,
            index,
            false,
            {
                index,
                z: Number(stepValue.z.toFixed(8)),
            },
        );
        yield frame(`x(z) from rho = ${task.rho}: ${stepValue.x.toFixed(6)}.`, 3, index, false, {
            index,
            x: Number(stepValue.x.toFixed(8)),
        });
        yield frame(
            `z / x = ${stepValue.ratio.toFixed(6)}${Math.abs(stepValue.z) < 1e-4 ? " (series limit)" : ""}.`,
            4,
            index,
            false,
            { index, ratio: Number(stepValue.ratio.toFixed(8)) },
        );
        yield frame(
            `Leading term alpha / ((FK)^((1-beta)/2) log-factor) = ${stepValue.leading.toFixed(6)}.`,
            4,
            index,
            false,
            {
                index,
                leading: Number(stepValue.leading.toFixed(8)),
                logFactor: Number(stepValue.logFactor.toFixed(8)),
            },
        );
        yield frame(`Maturity correction = ${stepValue.correction.toFixed(6)}.`, 4, index, false, {
            index,
            correction: Number(stepValue.correction.toFixed(8)),
        });
        vols[index] = stepValue.volatility;
        yield frame(
            `Implied volatility at ${strike} is ${stepValue.volatility.toFixed(6)}.`,
            4,
            index,
            false,
            {
                index,
                volatility: Number(stepValue.volatility.toFixed(8)),
            },
        );
    }

    yield frame(
        `Return the smile; at-the-money strike ${strikes[atm]} has volatility ${(vols[atm] ?? 0).toFixed(6)}.`,
        5,
        -1,
        true,
        { atmVolatility: Number((vols[atm] ?? 0).toFixed(8)) },
    );
}

const module: AlgorithmModule = {
    id: "sabr-volatility-model",
    name: "SABR Implied Volatility",
    category: "computational-finance",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: DEFAULT_TASK,
    visualType: "array",
    run,
    pseudocode: [
        "read the forward, the strikes, and the SABR parameters",
        "for each strike K",
        "compute z from nu, alpha, beta, and ln(F/K)",
        "compute x(z) from the correlation rho",
        "take z / x as 1 when z is near zero; build the leading term alpha / ((FK)^((1-beta)/2) * log-factor); add the maturity correction for alpha, rho, and nu; multiply the factors to get the Black implied volatility",
        "return the smile and the at-the-money volatility",
    ],
    education: {
        intuition:
            "A single volatility cannot explain why out-of-the-money options trade at different implied vols than at-the-money ones. SABR treats the volatility itself as random and correlated with the price. Beta controls how volatility scales with the forward, rho tilts the smile into a skew, and nu sets how wide it opens. Hagan's expansion turns that stochastic model into a one-line formula for the Black implied volatility at each strike, which is why traders can calibrate it in milliseconds.",
        invariants: [
            "As K tends to F, z and x both tend to 0 and their ratio tends to 1.",
            "The implied volatility is positive for every positive strike and parameter set.",
            "With rho = 0 and beta = 1 the smile is symmetric under K -> F^2 / K.",
            "With beta = 1 and nu = 0 the formula returns alpha for every strike.",
        ],
        correctness:
            "SABR prices are obtained by singular perturbation in the small parameter nu times maturity. Solving the backward Kolmogorov equation order by order gives the effective volatility, and matching it to a Black-Scholes model yields the implied volatility. The leading term accounts for the geometry of the forward map, the z/x ratio accounts for the correlation between price and volatility, and the final factor collects the O(T) correction. Each factor reduces to the known flat case when its parameter vanishes.",
        complexityRationale:
            "Each strike needs a fixed number of logarithms, powers, and arithmetic operations, so the work is linear in the number of strikes. Storing the smile and the frames costs linear space as well.",
        uses: [
            "Quoting and interpolating interest-rate swaption smiles",
            "Calibrating volatility surfaces to market quotes",
            "Risk-managing the skew of foreign-exchange options",
        ],
        references: [
            "Hagan, P. S., Kumar, D., Lesniewski, A. S., and Woodward, D. E., 'Managing Smile Risk', Wilmott Magazine, 2002",
            "Obloj, J., 'Fine-Tune Your Smile: Correction to Hagan's Formula', Wilmott Magazine, 2008",
            "Brigo, D. and Mercurio, F., Interest Rate Models - Theory and Practice, Springer",
        ],
        workedExample:
            "With F = 100, K = 100, alpha = 0.2, beta = 0.5, rho = -0.3, nu = 0.4, and T = 1, z is 0 so z/x is 1. The leading term is 0.2 / 100^0.25 = 0.0632 and the correction is 1 + 0.01/240 - 0.012/12.65 + (1.73/24) * 0.16 = 1.0106, so the at-the-money volatility is about 0.0639.",
    },
};

export default module;
