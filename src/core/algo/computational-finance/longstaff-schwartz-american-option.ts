/**
 * longstaff-schwartz-american-option.ts - Longstaff-Schwartz American Option
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Prices an American put by least-squares Monte Carlo. A set of simulated
 * stock paths is generated once; working backward from maturity, the method
 * regresses the discounted future cash flow of the in-the-money paths on a
 * quadratic in moneyness. The fitted value estimates the continuation value,
 * and a path exercises early whenever the immediate payoff is larger. The
 * final price averages the discounted cash flows and never falls below the
 * immediate intrinsic value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(paths x steps) plus constant 3 by 3 regressions per step
 *   Space: O(paths x steps) for the paths and O(paths) for the cash flows
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per path: spot at the current time, intrinsic value,
 *     estimated continuation, and the running cash flow.
 *   - The path being valued is YELLOW; exercised paths are RED at the end.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    spot?: number;
    strike?: number;
    rate?: number;
    volatility?: number;
    maturity?: number;
    steps?: number;
    paths?: number;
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

/** Solve a 3 by 3 system with partial pivoting; singular rows yield zero. */
function solve3(matrix: number[][], rhs: number[]): number[] {
    const m = matrix.map((row, i) => [row[0] ?? 0, row[1] ?? 0, row[2] ?? 0, rhs[i] ?? 0]);
    for (let col = 0; col < 3; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < 3; r += 1) {
            if (Math.abs(m[r]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = r;
        }
        if (Math.abs(m[pivot]?.[col] ?? 0) < 1e-12) continue;
        if (pivot !== col) {
            const tmp = m[col];
            m[col] = m[pivot] as number[];
            m[pivot] = tmp as number[];
        }
        const pv = m[col]?.[col] ?? 0;
        for (let r = col + 1; r < 3; r += 1) {
            const factor = (m[r]?.[col] ?? 0) / pv;
            for (let c = col; c < 4; c += 1) {
                (m[r] as number[])[c] = (m[r]?.[c] ?? 0) - factor * (m[col]?.[c] ?? 0);
            }
        }
    }
    const x = [0, 0, 0];
    for (let r = 2; r >= 0; r -= 1) {
        const pv = m[r]?.[r] ?? 0;
        let sum = m[r]?.[3] ?? 0;
        for (let c = r + 1; c < 3; c += 1) sum -= (m[r]?.[c] ?? 0) * (x[c] ?? 0);
        x[r] = Math.abs(pv) < 1e-12 ? 0 : sum / pv;
    }
    return x;
}

interface RowView {
    spot: number;
    intrinsic: number | null;
    continuation: number | null;
    cashflow: number;
    exercised: boolean;
}

/** Four columns per path; the active path is yellow and exercised rows red. */
function makeCells(rows: RowView[], active: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        const item = rows[row] as RowView;
        const values: Array<number | null> = [
            item.spot,
            item.intrinsic,
            item.continuation,
            item.cashflow,
        ];
        for (let col = 0; col < values.length; col += 1) {
            const value = values[col];
            let state: EntityState;
            if (done) state = item.exercised ? "error" : "sorted";
            else if (row === active) state = "comparing";
            else if (item.exercised) state = "error";
            else state = "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === null ? "-" : value.toFixed(4),
                value: value ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

/** The Longstaff-Schwartz generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const spot = Number.isFinite(task.spot) ? Math.max(1, Number(task.spot)) : 100;
    const strike = Number.isFinite(task.strike) ? Math.max(1, Number(task.strike)) : 100;
    const rate = Number.isFinite(task.rate) ? Number(task.rate) : 0.05;
    const volatility = Number.isFinite(task.volatility)
        ? Math.max(0, Number(task.volatility))
        : 0.2;
    const maturity = Number.isFinite(task.maturity) ? Math.max(0.01, Number(task.maturity)) : 1;
    const steps = Number.isFinite(task.steps)
        ? Math.max(2, Math.min(8, Math.floor(Number(task.steps))))
        : 5;
    const paths = Number.isFinite(task.paths)
        ? Math.max(4, Math.min(64, Math.floor(Number(task.paths))))
        : 24;
    const seed = Number.isFinite(task.seed) ? Number(task.seed) : 11;

    const dt = maturity / steps;
    const discountStep = Math.exp(-rate * dt);
    const drift = (rate - 0.5 * volatility * volatility) * dt;
    const volStep = volatility * Math.sqrt(dt);
    const normal = makeNormal(seed);

    const stock: number[][] = Array.from({ length: steps + 1 }, () =>
        new Array<number>(paths).fill(spot),
    );
    for (let t = 1; t <= steps; t += 1) {
        for (let p = 0; p < paths; p += 1) {
            const previous = stock[t - 1]?.[p] ?? spot;
            (stock[t] as number[])[p] = previous * Math.exp(drift + volStep * normal());
        }
    }

    const cashflow: number[] = new Array<number>(paths).fill(0);
    const exercise: number[] = new Array<number>(paths).fill(steps);
    for (let p = 0; p < paths; p += 1) {
        const terminal = stock[steps]?.[p] ?? spot;
        cashflow[p] = Math.max(strike - terminal, 0);
    }

    let step = 0;
    const view = (
        t: number,
        intrinsic: number[] | null,
        continuation: number[] | null,
    ): RowView[] =>
        Array.from({ length: paths }, (_, p) => ({
            spot: stock[t]?.[p] ?? spot,
            intrinsic: intrinsic ? (intrinsic[p] ?? 0) : null,
            continuation: continuation ? (continuation[p] ?? 0) : null,
            cashflow: cashflow[p] ?? 0,
            exercised: exercise[p] !== steps && exercise[p] !== undefined,
        }));

    const frame = (
        rows: RowView[],
        active: number,
        done: boolean,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(rows, active, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            spot,
            strike,
            rate,
            volatility,
            steps,
            paths,
            dt,
            price: 0,
            european: 0,
            ...extra,
        },
    });

    yield frame(
        view(0, null, null),
        -1,
        false,
        `American put: spot ${spot}, strike ${strike}, rate ${rate}, volatility ${volatility}.`,
        0,
    );
    step += 1;

    for (let t = 1; t <= steps; t += 1) {
        yield frame(
            view(t, null, null),
            -1,
            false,
            `Simulated time ${t}/${steps}: seeded shocks move every path forward.`,
            1,
        );
        step += 1;
    }

    const terminalPayoff = Array.from({ length: paths }, (_, p) =>
        Math.max(strike - (stock[steps]?.[p] ?? spot), 0),
    );
    yield frame(
        view(steps, terminalPayoff, null),
        -1,
        false,
        "Terminal cash flow = max(strike - spot, 0) on every path.",
        2,
    );
    step += 1;

    for (let t = steps - 1; t >= 1; t -= 1) {
        const intrinsic = Array.from({ length: paths }, (_, p) =>
            Math.max(strike - (stock[t]?.[p] ?? spot), 0),
        );
        yield frame(
            view(t, intrinsic, null),
            -1,
            false,
            `Backward step t = ${t}: examine paths that are in the money.`,
            3,
        );
        step += 1;

        const itm: number[] = [];
        for (let p = 0; p < paths; p += 1) if ((intrinsic[p] ?? 0) > 0) itm.push(p);

        const xs = itm.map((p) => (stock[t]?.[p] ?? spot) / strike);
        const ys = itm.map(
            (p) => (cashflow[p] ?? 0) * Math.exp(-rate * dt * ((exercise[p] ?? steps) - t)),
        );
        const xMean = xs.length > 0 ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;
        const xVar = xs.length > 0 ? xs.reduce((s, x) => s + (x - xMean) ** 2, 0) / xs.length : 0;

        let beta = [ys.length > 0 ? ys.reduce((s, y) => s + y, 0) / ys.length : 0, 0, 0];
        if (itm.length >= 3 && xVar > 1e-12) {
            const normalMatrix = [
                [0, 0, 0],
                [0, 0, 0],
                [0, 0, 0],
            ];
            const rhs = [0, 0, 0];
            for (let i = 0; i < xs.length; i += 1) {
                const x = xs[i] ?? 0;
                const basis = [1, x, x * x];
                for (let r = 0; r < 3; r += 1) {
                    for (let c = 0; c < 3; c += 1) {
                        (normalMatrix[r] as number[])[c] =
                            (normalMatrix[r]?.[c] ?? 0) + (basis[r] ?? 0) * (basis[c] ?? 0);
                    }
                    rhs[r] = (rhs[r] ?? 0) + (basis[r] ?? 0) * (ys[i] ?? 0);
                }
            }
            beta = solve3(normalMatrix, rhs);
        }

        const continuation: number[] = new Array<number>(paths).fill(0);
        for (const p of itm) {
            const x = (stock[t]?.[p] ?? spot) / strike;
            continuation[p] = Math.max(
                0,
                (beta[0] ?? 0) + (beta[1] ?? 0) * x + (beta[2] ?? 0) * x * x,
            );
        }

        yield frame(
            view(t, intrinsic, continuation),
            -1,
            false,
            `Regress discounted cash flow on 1, S/K, and (S/K)^2 over ${itm.length} in-the-money paths.`,
            4,
            { beta0: beta[0] ?? 0, beta1: beta[1] ?? 0, beta2: beta[2] ?? 0, itm: itm.length },
        );
        step += 1;

        for (const p of itm) {
            yield frame(
                view(t, intrinsic, continuation),
                p,
                false,
                `Path ${p}: continuation ${(continuation[p] ?? 0).toFixed(4)} versus intrinsic ${(intrinsic[p] ?? 0).toFixed(4)}.`,
                5,
                { path: p, continuation: continuation[p] ?? 0 },
            );
            step += 1;
        }
        if (itm.length === 0) {
            yield frame(
                view(t, intrinsic, continuation),
                -1,
                false,
                "No path is in the money, so there is nothing to exercise at this time.",
                5,
            );
            step += 1;
        }

        let exercised = 0;
        for (const p of itm) {
            if ((intrinsic[p] ?? 0) > (continuation[p] ?? 0)) {
                cashflow[p] = intrinsic[p] ?? 0;
                exercise[p] = t;
                exercised += 1;
            }
        }
        yield frame(
            view(t, intrinsic, continuation),
            -1,
            false,
            `Exercise ${exercised} path(s) at t = ${t}; the rest keep their future cash flow.`,
            6,
        );
        step += 1;
    }

    let discountedSum = 0;
    for (let p = 0; p < paths; p += 1)
        discountedSum += (cashflow[p] ?? 0) * Math.exp(-rate * dt * (exercise[p] ?? steps));
    const continuationPrice = discountedSum / paths;
    const price = Math.max(continuationPrice, Math.max(strike - spot, 0));
    const european =
        (terminalPayoff.reduce((s, x) => s + x, 0) / paths) * Math.exp(-rate * maturity);

    yield frame(
        view(0, null, null),
        -1,
        false,
        `Average discounted cash flow ${continuationPrice.toFixed(4)}; floor at intrinsic ${Math.max(strike - spot, 0).toFixed(4)}.`,
        7,
    );
    step += 1;
    yield frame(
        view(0, null, null),
        -1,
        true,
        `Final: American ${price.toFixed(4)} versus European ${european.toFixed(4)} on the same paths.`,
        8,
        { price, european, americanPremium: price - european },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An American option can be exercised at any date, so its value is the best of holding and exercising along each path. Simulating many paths gives the future cash flows, but the continuation value is unknown. Least-squares Monte Carlo solves that by looking across paths at each date: paths with similar stock prices should have similar continuation values, so a regression through their discounted future cash flows provides an estimate. Each path then decides whether to exercise.",
        invariants: [
            "Every cash flow is discounted back to time zero with its own exercise date.",
            "The American price is at least the immediate intrinsic value.",
            "The decision at time t uses only information available at time t.",
        ],
        correctness:
            "At maturity the value is the payoff. Going backward, the true continuation value is the conditional expectation of the remaining payoff given the current stock price. Projecting the realized discounted cash flows onto functions of the price estimates that conditional expectation by least squares. Exercising when the intrinsic value exceeds the estimate can only improve each path's realized payoff relative to never exercising, and averaging the improved discounted payoffs is a lower-biased estimate of the American value. Taking the maximum with the intrinsic value enforces the no-arbitrage floor.",
        complexityRationale:
            "Simulating paths costs O(paths x steps). Each backward date builds and solves a fixed 3 by 3 system over the in-the-money paths, which is linear in the number of paths, so the total remains O(paths x steps). Storing every path is O(paths x steps), while the cash flows and exercise times are O(paths).",
        uses: [
            "Pricing American puts and calls on many underlyings",
            "Valuing Bermudan swaptions and other early-exercise contracts",
            "Benchmarking tree and finite-difference prices in high dimensions",
        ],
        references: [
            "Longstaff and Schwartz, Valuing American Options by Simulation: A Simple Least-Squares Approach, Review of Financial Studies, 2001",
            "Glasserman, Monte Carlo Methods in Financial Engineering, the American option chapter",
            "Cox, Ross, and Rubinstein, Option Pricing: A Simplified Approach, Journal of Financial Economics, 1979",
        ],
        workedExample:
            "With 24 paths, five steps, spot and strike 100, five percent rate, and twenty percent volatility, the backward pass first fits a quadratic to the in-the-money paths at time four. A path with intrinsic 8 and fitted continuation 6 exercises and locks in 8, while a path with intrinsic 3 and continuation 5 keeps its future cash flow. Discounting every final cash flow and averaging gives a put price a little above the European value.",
    },
    id: "longstaff-schwartz-american-option",
    name: "Longstaff-Schwartz American Option",
    category: "computational-finance",
    complexity: { time: "O(paths x steps)", space: "O(paths x steps)" },
    defaultInput: {
        spot: 100,
        strike: 100,
        rate: 0.05,
        volatility: 0.2,
        maturity: 1,
        steps: 5,
        paths: 24,
        seed: 11,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read spot, strike, rate, volatility, steps, and path count",
        "simulate each path forward with seeded normal shocks",
        "set the terminal cash flow to the payoff at maturity",
        "for each earlier time t working backward",
        "for in-the-money paths, regress discounted future cash flow on 1, S/K, and (S/K)^2",
        "estimate the continuation value from the fitted quadratic",
        "if the immediate payoff exceeds continuation, exercise: replace the cash flow and record time t",
        "discount each path's cash flow to today and average to get the price",
        "done: report the American price and the European price on the same paths",
    ],
};

export default module;
