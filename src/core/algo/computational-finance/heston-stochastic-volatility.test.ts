/**
 * heston-stochastic-volatility.test.ts - Independent Black-Scholes limit
 * oracle, nonnegativity, price bounds, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./heston-stochastic-volatility";
import type { VisualFrame } from "@/types";

interface Input {
    s0: number;
    v0: number;
    rate: number;
    kappa: number;
    theta: number;
    xi: number;
    rho: number;
    maturity: number;
    steps: number;
    paths: number;
    strike: number;
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

function normalCdf(x: number): number {
    return 0.5 * (1 + erf(x / Math.SQRT2));
}

function blackScholesCall(s0: number, strike: number, rate: number, sigma: number, maturity: number): number {
    const root = sigma * Math.sqrt(maturity);
    const d1 = (Math.log(s0 / strike) + (rate + (sigma * sigma) / 2) * maturity) / root;
    const d2 = d1 - root;
    return s0 * normalCdf(d1) - strike * Math.exp(-rate * maturity) * normalCdf(d2);
}

/** Effective volatility of the deterministic variance path used by the Euler scheme. */
function effectiveSigma({ v0, kappa, theta, maturity, steps, xi }: Input): number {
    expect(xi).toBe(0);
    const dt = maturity / steps;
    let variance = v0;
    let sum = 0;
    for (let t = 0; t < steps; t += 1) {
        sum += variance;
        variance = Math.max(0, variance + kappa * (theta - variance) * dt);
    }
    return Math.sqrt((sum * dt) / maturity);
}

describe("Heston stochastic volatility", () => {
    it("reduces to Black-Scholes when v0 = theta and xi = 0", () => {
        const input: Input = {
            ...(mod.defaultInput as Input),
            v0: 0.04,
            theta: 0.04,
            xi: 0,
            rho: 0,
            paths: 1200,
            steps: 32,
        };
        const frames = collect(input);
        const last = frames.at(-1)!;
        const expected = blackScholesCall(input.s0, input.strike, input.rate, Math.sqrt(0.04), input.maturity);
        expect(last.meta["price"] as number).toBeCloseTo(expected, 0);
        expect(Math.abs((last.meta["price"] as number) - expected)).toBeLessThan(2);
        expect(last.meta["minVariance"]).toBeCloseTo(0.04, 8);
        expect(last.meta["maxVariance"]).toBeCloseTo(0.04, 8);
    });

    it("matches Black-Scholes with the effective variance when v0 differs from theta", () => {
        const input: Input = {
            ...(mod.defaultInput as Input),
            v0: 0.09,
            theta: 0.04,
            kappa: 2,
            xi: 0,
            paths: 1200,
            steps: 32,
        };
        const sigma = effectiveSigma(input);
        const expected = blackScholesCall(input.s0, input.strike, input.rate, sigma, input.maturity);
        const last = collect(input).at(-1)!;
        expect(Math.abs((last.meta["price"] as number) - expected)).toBeLessThan(2);
    });

    it("never lets a variance fall below zero", () => {
        for (const frame of collect(mod.defaultInput)) {
            expect(frame.meta["minVariance"] as number).toBeGreaterThanOrEqual(0);
        }
    });

    it("keeps the price between zero and the stock price", () => {
        const input = mod.defaultInput as Input;
        const price = collect(input).at(-1)!.meta["price"] as number;
        expect(price).toBeGreaterThanOrEqual(0);
        expect(price).toBeLessThanOrEqual(input.s0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as Input;
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.paths);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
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
