/**
 * lmsr-prediction-market.test.ts - Independent cost and price oracle, path
 * independence, loss bound, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lmsr-prediction-market";
import type { VisualFrame } from "@/types";

function referenceCost(quantities: number[], liquidity: number): number {
    const max = Math.max(...quantities);
    return (
        max +
        liquidity *
            Math.log(
                quantities.reduce((sum, value) => sum + Math.exp((value - max) / liquidity), 0),
            )
    );
}

function referencePrices(quantities: number[], liquidity: number): number[] {
    const max = Math.max(...quantities);
    const exps = quantities.map((value) => Math.exp((value - max) / liquidity));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)] as VisualFrame[];
}

function checkFrames(frames: VisualFrame[], outcomes: number, requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities).toHaveLength(outcomes);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        const prices = frame.meta["prices"] as number[];
        expect(prices).toHaveLength(outcomes);
        expect(prices.reduce((sum, price) => sum + price, 0)).toBeCloseTo(1, 10);
        expect(prices.every((price) => price > 0)).toBe(true);
    });
    if (requireAllLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(used.size).toBe(mod.pseudocode?.length ?? 0);
    }
}

describe("LMSR prediction market", () => {
    it("matches an independent cost and price computation", () => {
        const final = framesFor(mod.defaultInput).at(-1)!;
        checkFrames(framesFor(mod.defaultInput), 3, true);
        const quantities = final.meta["quantities"] as number[];
        expect(quantities).toEqual([4, 4, 5]);
        expect(Number(final.meta["cost"])).toBeCloseTo(referenceCost(quantities, 10), 10);
        const prices = final.meta["prices"] as number[];
        referencePrices(quantities, 10).forEach((price, index) =>
            expect(prices[index]!).toBeCloseTo(price, 10),
        );
    });

    it("charges the same total regardless of trade order", () => {
        const first = framesFor({
            outcomes: ["A", "B"],
            liquidity: 8,
            trades: [
                { outcome: 0, shares: 5 },
                { outcome: 1, shares: 3 },
            ],
        }).at(-1)!;
        const second = framesFor({
            outcomes: ["A", "B"],
            liquidity: 8,
            trades: [
                { outcome: 1, shares: 3 },
                { outcome: 0, shares: 5 },
            ],
        }).at(-1)!;
        expect(Number(first.meta["revenue"])).toBeCloseTo(Number(second.meta["revenue"]), 10);
        expect(first.meta["quantities"]).toEqual(second.meta["quantities"]);
    });

    it("keeps the market-maker loss within the liquidity bound", () => {
        const final = framesFor({
            outcomes: ["A", "B", "C"],
            liquidity: 10,
            trades: [{ outcome: 0, shares: 100 }],
        }).at(-1)!;
        const bound = Number(final.meta["maxLoss"]);
        expect(bound).toBeCloseTo(10 * Math.log(3), 10);
        expect(Number(final.meta["worstCaseLoss"])).toBeLessThanOrEqual(bound + 1e-9);
        expect(Number(final.meta["worstCaseLoss"])).toBeGreaterThan(bound - 1e-3);
    });

    it("is deterministic across runs", () => {
        const first = framesFor(mod.defaultInput).at(-1)!;
        const second = framesFor(mod.defaultInput).at(-1)!;
        expect(first.meta["prices"]).toEqual(second.meta["prices"]);
        expect(first.meta["revenue"]).toBe(second.meta["revenue"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(3 + 4 * 4 + 1);
        expect(generator.next().done).toBe(true);
    });
});
