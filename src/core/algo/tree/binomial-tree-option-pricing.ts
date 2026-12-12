/**
 * binomial-tree-option-pricing.ts - European Option on a Binomial Lattice
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A stock price that moves up by a factor u or down by a factor d each step
 * forms a recombining lattice: after i steps there are i + 1 distinct prices
 * S0 * u^j * d^(i-j). Under the risk-neutral measure the up probability is
 * p = (1 + r - d) / (u - d) and every step is discounted by 1 / (1 + r).
 *
 * The option value is computed backward. At the final step it is the payoff
 * max(S - K, 0) for a call or max(K - S, 0) for a put. One step earlier it is
 * the discounted probability-weighted average of the two children. Repeating
 * to the root gives the arbitrage-free price.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps^2) - the lattice has (steps + 1)(steps + 2) / 2 nodes
 *   Space: O(steps^2) for the prices and values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The level being built or valued is YELLOW (comparing).
 *   - Nodes with a final value are GREEN (sorted).
 *   - Future nodes stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With d < 1 + r < u the risk-neutral probability lies in (0, 1).
 *   - The lattice recombines, so an up then down equals a down then up.
 *   - The European price depends only on the terminal distribution.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface OptionInput {
    spot?: number;
    up?: number;
    down?: number;
    rate?: number;
    steps?: number;
    strike?: number;
    kind?: "call" | "put";
}

const DEFAULTS: Required<OptionInput> = {
    spot: 100,
    up: 1.2,
    down: 0.8,
    rate: 0.05,
    steps: 4,
    strike: 100,
    kind: "call",
};

function finiteOr(value: unknown, fallback: number): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OptionInput | null) ?? {};
    const spot = Math.max(1e-9, finiteOr(task.spot, DEFAULTS.spot));
    const up = Math.max(1.0001, finiteOr(task.up, DEFAULTS.up));
    let down = finiteOr(task.down, DEFAULTS.down);
    down = Math.min(0.9999, Math.max(1e-6, down));
    const rate = Math.max(-0.99, finiteOr(task.rate, DEFAULTS.rate));
    const steps = Math.min(5, Math.max(1, Math.trunc(finiteOr(task.steps, DEFAULTS.steps))));
    const strike = Math.max(0, finiteOr(task.strike, DEFAULTS.strike));
    const kind = task.kind === "put" ? "put" : "call";

    const pRaw = (1 + rate - down) / (up - down);
    const p = Math.min(1, Math.max(0, pRaw));
    const q = 1 - p;
    const discount = 1 / (1 + rate);

    const idOf = (i: number, j: number): string => `node-${i}-${j}`;
    const priceAt = (i: number, j: number): number => spot * Math.pow(up, j) * Math.pow(down, i - j);
    const payoff = (price: number): number => (kind === "call" ? Math.max(price - strike, 0) : Math.max(strike - price, 0));

    const value = new Map<string, number>();
    const stateOf = new Map<string, EntityState>();

    const entitiesFor = (maxLevel: number): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let i = 0; i <= maxLevel; i += 1) {
            for (let j = 0; j <= i; j += 1) {
                const key = `${i}-${j}`;
                const price = priceAt(i, j);
                const parent = i === 0 ? "root" : idOf(i - 1, Math.min(j, i - 1));
                const v = value.get(key);
                out.push({
                    id: idOf(i, j),
                    type: "node",
                    label: price.toFixed(2),
                    value: v ?? price,
                    state: stateOf.get(key) ?? "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        parentId: parent === "root" ? "root" : parent,
                        level: i,
                        upMoves: j,
                        price,
                        ...(v === undefined ? {} : { optionValue: v }),
                    },
                });
            }
        }
        return out;
    };

    const edgesFor = (maxLevel: number): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (let i = 1; i <= maxLevel; i += 1) {
            for (let j = 0; j <= i; j += 1) {
                if (j <= i - 1) {
                    out.push({
                        id: `edge-down-${i - 1}-${j}-${i}-${j}`,
                        sourceId: idOf(i - 1, j),
                        targetId: idOf(i, j),
                        label: "d",
                        state: "idle",
                        directed: false,
                    });
                }
                if (j >= 1) {
                    out.push({
                        id: `edge-up-${i - 1}-${j - 1}-${i}-${j}`,
                        sourceId: idOf(i - 1, j - 1),
                        targetId: idOf(i, j),
                        label: "u",
                        state: "idle",
                        directed: false,
                    });
                }
            }
        }
        return out;
    };

    const valuesObject = (): Record<string, MetaValue> => {
        const out: Record<string, MetaValue> = {};
        for (const [key, v] of value) {
            out[key] = Number(v.toFixed(8));
        }
        return out;
    };

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        maxLevel: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entitiesFor(maxLevel),
            edges: edgesFor(maxLevel),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                p: Number(p.toFixed(8)),
                discount: Number(discount.toFixed(8)),
                level: maxLevel,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Spot ${spot}, up ${up}, down ${down}, rate ${rate}, ${steps} steps, strike ${strike}, ${kind}.`,
        0,
        0,
        { nodes: ((steps + 1) * (steps + 2)) / 2, kind },
    );
    yield emit(
        `Risk-neutral p = (1 + r - d) / (u - d) = ${p.toFixed(4)}; discount ${discount.toFixed(4)}.`,
        1,
        0,
    );

    for (let i = 0; i <= steps; i += 1) {
        for (let j = 0; j <= i; j += 1) {
            stateOf.set(`${i}-${j}`, i === steps ? "active" : "comparing");
        }
        yield emit(
            `Level ${i}: prices ${Array.from({ length: i + 1 }, (_, j) => priceAt(i, j).toFixed(2)).join(", ")}.`,
            2,
            i,
        );
        for (let j = 0; j <= i; j += 1) {
            stateOf.set(`${i}-${j}`, "visited");
        }
    }

    for (let j = 0; j <= steps; j += 1) {
        const key = `${steps}-${j}`;
        value.set(key, payoff(priceAt(steps, j)));
        stateOf.set(key, "sorted");
    }
    yield emit(`Terminal payoffs at level ${steps}: ${Array.from({ length: steps + 1 }, (_, j) => (value.get(`${steps}-${j}`) ?? 0).toFixed(2)).join(", ")}.`, 3, steps);

    for (let i = steps - 1; i >= 0; i -= 1) {
        for (let j = 0; j <= i; j += 1) {
            stateOf.set(`${i}-${j}`, "comparing");
        }
        const averages: number[] = [];
        for (let j = 0; j <= i; j += 1) {
            const avg = p * (value.get(`${i + 1}-${j + 1}`) ?? 0) + q * (value.get(`${i + 1}-${j}`) ?? 0);
            averages.push(avg);
        }
        yield emit(
            `Level ${i}: probability-weighted averages ${averages.map((v) => v.toFixed(2)).join(", ")}.`,
            4,
            steps,
            { averages: averages.map((v) => Number(v.toFixed(8))) },
        );
        for (let j = 0; j <= i; j += 1) {
            const avg = p * (value.get(`${i + 1}-${j + 1}`) ?? 0) + q * (value.get(`${i + 1}-${j}`) ?? 0);
            value.set(`${i}-${j}`, avg * discount);
            stateOf.set(`${i}-${j}`, "sorted");
        }
        yield emit(
            `Level ${i}: discount by ${discount.toFixed(4)} to ${Array.from({ length: i + 1 }, (_, j) => (value.get(`${i}-${j}`) ?? 0).toFixed(2)).join(", ")}.`,
            5,
            steps,
        );
    }

    const price = value.get("0-0") ?? 0;
    yield emit(`European ${kind} price at the root is ${price.toFixed(4)}.`, 6, steps, {
        price: Number(price.toFixed(8)),
        values: valuesObject(),
    });
}

const module: AlgorithmModule = {
    id: "binomial-tree-option-pricing",
    name: "Binomial Tree Option Pricing",
    category: "tree",
    complexity: { time: "O(steps^2)", space: "O(steps^2)" },
    defaultInput: { ...DEFAULTS },
    visualType: "tree",
    run,
    pseudocode: [
        "read spot, up, down, rate, steps, strike, and option kind",
        "compute risk-neutral probability and discount factor",
        "build the binomial price lattice level by level",
        "set terminal value to the option payoff",
        "average the two child values with their probabilities",
        "discount the average and repeat one level up",
        "return the value at the root",
    ],
    education: {
        intuition:
            "Instead of guessing where the stock will go, price the option as if investors are risk neutral. Each step the stock rises by u with probability p or falls by d otherwise, where p makes the expected return equal the risk-free rate. Work backward from the known payoff at expiry, averaging and discounting at every node.",
        invariants: [
            "Every node at level i has price S0 * u^j * d^(i-j).",
            "The up and down probabilities sum to one and price the stock at the risk-free rate.",
            "After processing level i every node at that level holds its fair option value.",
        ],
        correctness:
            "Risk-neutral pricing says the option value is the discounted expectation of its payoff under the measure that makes the discounted stock a martingale. On the lattice the conditional expectation at a node is p times the up child plus q times the down child, so the backward recurrence computes exactly that expectation one level at a time. Starting from the terminal payoff and discounting once per step reaches the root with the discounted expectation over all paths, which is the no-arbitrage price for a European option.",
        complexityRationale:
            "The recombining lattice has 1 + 2 + ... + (steps + 1) nodes, which is O(steps^2). Each node is visited once when it is created and once when it is valued, so both time and space are O(steps^2).",
        uses: [
            "Pricing European and American options",
            "Teaching risk-neutral valuation",
            "Sensitivity analysis for Greeks on a lattice",
        ],
        references: [
            "Cox, Ross, and Rubinstein, 'Option Pricing: A Simplified Approach', Journal of Financial Economics (1979)",
            "Hull, Options, Futures, and Other Derivatives, Chapter 13",
        ],
        workedExample:
            "With spot 100, u = 1.2, d = 0.8, r = 0.05, strike 100, one step and a call: p = (1.05 - 0.8) / 0.4 = 0.625. Terminal payoffs are 20 and 0, so the price is (0.625 * 20 + 0.375 * 0) / 1.05 = 11.90.",
    },
};

export default module;
