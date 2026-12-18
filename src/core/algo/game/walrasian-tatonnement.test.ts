/**
 * walrasian-tatonnement.test.ts - Closed-form equilibrium oracle, bisection
 * root, budget balance and Walras' law, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, { demands, excessDemand, incomes, type Consumer } from "./walrasian-tatonnement";
import type { VisualFrame } from "@/types";

const CONSUMERS: Consumer[] = [
    { alpha: [0.5, 0.5], endowment: [2, 4] },
    { alpha: [0.3, 0.7], endowment: [3, 1] },
];

/** Closed-form equilibrium of the two-good Cobb-Douglas economy. */
function analyticPrice(consumers: Consumer[]): number {
    const endowment1 = consumers.reduce((sum, c) => sum + (c.endowment[0] ?? 0), 0);
    const weightedEndowment1 = consumers.reduce(
        (sum, c) => sum + (c.alpha[0] ?? 0) * (c.endowment[0] ?? 0),
        0,
    );
    const weightedEndowment2 = consumers.reduce(
        (sum, c) => sum + (c.alpha[0] ?? 0) * (c.endowment[1] ?? 0),
        0,
    );
    return weightedEndowment2 / (endowment1 - weightedEndowment1);
}

/** Independent bisection root of excess demand. */
function bisect(consumers: Consumer[], low = 0.01, high = 20): number {
    let lo = low;
    let hi = high;
    for (let i = 0; i < 200; i += 1) {
        const mid = (lo + hi) / 2;
        if (excessDemand(mid, consumers) > 0) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("WalrasianTatonnement", () => {
    it("converges to the closed-form equilibrium and the bisection root", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        const price = Number(last?.["price"]);
        expect(Math.abs(Number(last?.["excess"]))).toBeLessThan(1e-3);
        expect(Math.abs(price - analyticPrice(CONSUMERS))).toBeLessThan(1e-3);
        expect(Math.abs(price - bisect(CONSUMERS))).toBeLessThan(1e-3);
        expect(last?.["done"]).toBe(true);
    });

    it("balances every consumer's budget and satisfies Walras' law", () => {
        for (const price of [0.2, 0.5, 1, 3, 10]) {
            const income = incomes(price, CONSUMERS);
            const basket = demands(price, CONSUMERS);
            basket.forEach((item, index) => {
                expect(item[0]!).toBeGreaterThanOrEqual(0);
                expect(item[1]!).toBeGreaterThanOrEqual(0);
                expect(price * item[0]! + item[1]!).toBeCloseTo(income[index]!, 9);
            });
            const z1 = excessDemand(price, CONSUMERS);
            const z2 =
                basket.reduce((sum, item) => sum + item[1]!, 0) -
                CONSUMERS.reduce((sum, c) => sum + (c.endowment[1] ?? 0), 0);
            expect(price * z1 + z2).toBeCloseTo(0, 9);
        }
    });

    it("raises the price for positive excess demand and lowers it otherwise", () => {
        expect(excessDemand(0.3, CONSUMERS)).toBeGreaterThan(0);
        expect(excessDemand(3, CONSUMERS)).toBeLessThan(0);
        const frames = [...mod.run({ consumers: CONSUMERS, start: 0.3, step: 0.2, iterations: 2 })];
        const prices = frames.map((frame) => Number(frame.meta["price"]));
        const updated = frames.findIndex((frame) => frame.codeLineNumber === 5);
        expect(updated).toBeGreaterThan(0);
        expect(prices[updated]).toBeGreaterThan(prices[updated - 1]!);
    });

    it("stays at equilibrium when it starts there", () => {
        const frames = [
            ...mod.run({
                consumers: CONSUMERS,
                start: analyticPrice(CONSUMERS),
                step: 0.2,
                iterations: 5,
            }),
        ];
        const last = frames[frames.length - 1]?.meta;
        expect(Math.abs(Number(last?.["price"]) - analyticPrice(CONSUMERS))).toBeLessThan(1e-9);
        expect(Math.abs(Number(last?.["excess"]))).toBeLessThan(1e-9);
    });

    it("produces identical frames on every run", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(7);
        expect(generator.next().done).toBe(true);
    });
});
