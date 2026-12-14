/**
 * glosten-milgrom.test.ts - Independent Bayesian enumeration oracle, quote
 * ordering, belief direction, zero-information limit, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./glosten-milgrom";

interface Input {
    low: number;
    high: number;
    priorHigh: number;
    informed: number;
    trades: Array<"buy" | "sell">;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate value and trader type, then condition on the observed action. */
function quoteFor(input: Input, belief: number): { bid: number; ask: number } {
    let bidNum = 0;
    let bidDen = 0;
    let askNum = 0;
    let askDen = 0;
    for (const value of [input.low, input.high]) {
        const pValue = value === input.high ? belief : 1 - belief;
        for (const informed of [true, false]) {
            const pType = informed ? input.informed : 1 - input.informed;
            const noise = 0.5;
            const pBuy = informed ? (value === input.high ? 1 : 0) : noise;
            const pSell = informed ? (value === input.low ? 1 : 0) : noise;
            askNum += value * pValue * pType * pBuy;
            askDen += pValue * pType * pBuy;
            bidNum += value * pValue * pType * pSell;
            bidDen += pValue * pType * pSell;
        }
    }
    return {
        bid: bidDen > 0 ? bidNum / bidDen : input.low,
        ask: askDen > 0 ? askNum / askDen : input.high,
    };
}

function oracle(input: Input): Array<{ belief: number; bid: number; ask: number }> {
    let belief = input.priorHigh;
    const history: Array<{ belief: number; bid: number; ask: number }> = [];
    for (const trade of input.trades) {
        const pHighBuy = input.informed + (1 - input.informed) / 2;
        const pLowBuy = (1 - input.informed) / 2;
        const jointHigh = belief * (trade === "buy" ? pHighBuy : pLowBuy);
        const jointLow = (1 - belief) * (trade === "buy" ? pLowBuy : pHighBuy);
        const probAction = jointHigh + jointLow;
        belief = probAction > 0 ? jointHigh / probAction : belief;
        const quote = quoteFor(input, belief);
        history.push({ belief, bid: quote.bid, ask: quote.ask });
    }
    return history;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length).toBe(6 + input.trades.length);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Glosten-Milgrom market making", () => {
    it("matches the independent Bayesian enumeration", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        const history = frames.at(-1)!.meta["history"] as Array<{ belief: number; bid: number; ask: number }>;
        const expected = oracle(input);
        expect(history).toHaveLength(expected.length);
        expected.forEach((entry, index) => {
            expect(history[index]!.belief).toBeCloseTo(entry.belief, 3);
            expect(history[index]!.bid).toBeCloseTo(entry.bid, 3);
            expect(history[index]!.ask).toBeCloseTo(entry.ask, 3);
        });
        checkFrames(frames, input);
    });

    it("keeps bid below mid below ask", () => {
        const input = mod.defaultInput as Input;
        for (const frame of collect()) {
            const bid = frame.meta["bid"] as number;
            const ask = frame.meta["ask"] as number;
            const belief = frame.meta["belief"] as number;
            const mid = belief * input.high + (1 - belief) * input.low;
            expect(bid).toBeLessThanOrEqual(mid + 1e-6);
            expect(mid).toBeLessThanOrEqual(ask + 1e-6);
            expect(bid).toBeLessThanOrEqual(ask + 1e-6);
        }
    });

    it("moves the belief up after a buy and down after a sell", () => {
        const prior = 0.5;
        const buy = collect({ ...(mod.defaultInput as Input), priorHigh: prior, trades: ["buy"] }).at(-1)!;
        const sell = collect({ ...(mod.defaultInput as Input), priorHigh: prior, trades: ["sell"] }).at(-1)!;
        expect(buy.meta["belief"] as number).toBeGreaterThan(prior);
        expect(sell.meta["belief"] as number).toBeLessThan(prior);
    });

    it("has no spread when nobody is informed", () => {
        const last = collect({ ...(mod.defaultInput as Input), informed: 0 }).at(-1)!;
        expect(last.meta["spread"]).toBeCloseTo(0, 6);
        expect(last.meta["belief"]).toBeCloseTo(0.5, 6);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
