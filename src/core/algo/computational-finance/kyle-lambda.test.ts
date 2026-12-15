/**
 * kyle-lambda.test.ts - Independent closed-form oracle, regression slope of
 * price on order flow, equilibrium identity, profit accounting, frame shape,
 * line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kyle-lambda";

interface Input {
    priorMean: number;
    priorVar: number;
    noiseVar: number;
    values: number[];
    noise: number[];
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function slope(xs: number[], ys: number[]): number {
    const mx = xs.reduce((sum, value) => sum + value, 0) / xs.length;
    const my = ys.reduce((sum, value) => sum + value, 0) / ys.length;
    let numerator = 0;
    let denominator = 0;
    for (let index = 0; index < xs.length; index += 1) {
        numerator += (xs[index]! - mx) * (ys[index]! - my);
        denominator += (xs[index]! - mx) ** 2;
    }
    return denominator === 0 ? 0 : numerator / denominator;
}

describe("Kyle's lambda", () => {
    it("matches the closed-form equilibrium", () => {
        const last = collect().at(-1)!;
        expect(last.meta["lambda"] as number).toBeCloseTo(Math.sqrt(input.priorVar) / (2 * Math.sqrt(input.noiseVar)), 12);
        expect(last.meta["beta"] as number).toBeCloseTo(Math.sqrt(input.noiseVar) / Math.sqrt(input.priorVar), 12);
    });

    it("has price impact equal to the regression slope of price on order flow", () => {
        const last = collect().at(-1)!;
        const totals = last.meta["totals"] as number[];
        const prices = last.meta["prices"] as number[];
        expect(slope(totals, prices)).toBeCloseTo(last.meta["lambda"] as number, 10);
    });

    it("satisfies lambda·beta = 1/2 and the pricing identity", () => {
        const last = collect().at(-1)!;
        const lambda = last.meta["lambda"] as number;
        const beta = last.meta["beta"] as number;
        const totals = last.meta["totals"] as number[];
        const prices = last.meta["prices"] as number[];
        expect(lambda * beta).toBeCloseTo(0.5, 12);
        prices.forEach((price, index) => expect(price).toBeCloseTo(input.priorMean + lambda * totals[index]!, 10));
    });

    it("accounts for every profit exactly", () => {
        const last = collect().at(-1)!;
        const orders = last.meta["orders"] as number[];
        const prices = last.meta["prices"] as number[];
        const profits = last.meta["profits"] as number[];
        profits.forEach((profit, index) => {
            expect(profit).toBeCloseTo((input.values[index]! - prices[index]!) * orders[index]!, 10);
        });
        const average = profits.reduce((sum, value) => sum + value, 0) / profits.length;
        expect(last.meta["averageProfit"] as number).toBeCloseTo(average, 12);
        const secondMoment = input.values.reduce((sum, value) => sum + (value - input.priorMean) ** 2, 0) / input.values.length;
        const crossMoment =
            input.values.reduce((sum, value, index) => sum + (value - input.priorMean) * input.noise[index]!, 0) / input.values.length;
        // Profit_i = (1/2) beta delta_i^2 - (1/2) delta_i u_i, averaged over the sample.
        expect(average).toBeCloseTo(0.5 * (Math.sqrt(input.noiseVar) / Math.sqrt(input.priorVar)) * secondMoment - 0.5 * crossMoment, 10);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        const n = input.values.length;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(n * 5);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_line, index) => index));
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
