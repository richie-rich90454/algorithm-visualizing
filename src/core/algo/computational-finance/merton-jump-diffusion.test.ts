/**
 * merton-jump-diffusion.test.ts - Independent Monte Carlo oracle, the
 * Black-Scholes limit, the Poisson mixture decomposition, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./merton-jump-diffusion";
import type { VisualFrame } from "@/types";

interface Input {
    spot: number;
    strike: number;
    time: number;
    rate: number;
    volatility: number;
    jumpIntensity: number;
    jumpMean: number;
    jumpVolatility: number;
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Deterministic 32-bit LCG, high bits used as the uniform. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return (state + 1) / 4294967296;
    };
}

function gaussian(rand: () => number): number {
    const u1 = Math.max(1e-12, rand());
    const u2 = rand();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function poisson(mean: number, rand: () => number): number {
    const limit = Math.exp(-mean);
    let product = 1;
    let count = 0;
    do {
        count += 1;
        product *= rand();
    } while (product > limit);
    return count - 1;
}

/** Independent risk-neutral Monte Carlo estimator with its standard error. */
function monteCarlo(input: Input, paths: number, seed: number): { mean: number; stderr: number } {
    const rand = makeRandom(seed);
    const compensator = Math.exp(input.jumpMean + 0.5 * input.jumpVolatility ** 2) - 1;
    const lambdaT = input.jumpIntensity * input.time;
    const drift = (input.rate - input.jumpIntensity * compensator - 0.5 * input.volatility ** 2) * input.time;
    const diffusion = input.volatility * Math.sqrt(input.time);
    let sum = 0;
    let sumSquares = 0;
    for (let path = 0; path < paths; path += 1) {
        const z = gaussian(rand);
        const jumps = poisson(lambdaT, rand);
        let jumpSum = 0;
        for (let j = 0; j < jumps; j += 1) jumpSum += input.jumpMean + input.jumpVolatility * gaussian(rand);
        const terminal = input.spot * Math.exp(drift + diffusion * z + jumpSum);
        const payoff = Math.max(0, terminal - input.strike) * Math.exp(-input.rate * input.time);
        sum += payoff;
        sumSquares += payoff * payoff;
    }
    const mean = sum / paths;
    const variance = Math.max(0, sumSquares / paths - mean * mean);
    return { mean, stderr: Math.sqrt(variance / paths) };
}

function checkFrames(frames: VisualFrame[]): void {
    const bars = frames[0]!.entities.length;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(bars);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Merton jump-diffusion", () => {
    const input = mod.defaultInput as Input;

    it("agrees with an independent Monte Carlo estimator", () => {
        const final = drain(input).at(-1)!.meta;
        const price = Number(final["price"]);
        const reference = monteCarlo(input, 200000, 20240613);
        expect(Math.abs(price - reference.mean)).toBeLessThan(3.5 * reference.stderr);
    });

    it("reduces to Black-Scholes when the jump intensity is zero", () => {
        const final = drain({ ...input, jumpIntensity: 0, jumpMean: 0, jumpVolatility: 0 }).at(-1)!.meta;
        expect(Number(final["termCount"])).toBeLessThanOrEqual(2);
        expect((final["contributions"] as number[]).slice(1).every((term) => term === 0)).toBe(true);
        expect(Number(final["price"])).toBeCloseTo(10.4506, 3);
        expect(Number(final["price"])).toBeCloseTo((final["bsValues"] as number[])[0]!, 12);
    });

    it("keeps the Poisson mixture consistent", () => {
        const final = drain(input).at(-1)!.meta;
        const weights = final["weights"] as number[];
        const bs = final["bsValues"] as number[];
        const terms = final["contributions"] as number[];
        const cumulative = final["cumulative"] as number[];
        const lambdaT = input.jumpIntensity * input.time;
        let factorial = 1;
        weights.forEach((weight, n) => {
            if (n > 0) factorial *= n;
            expect(weight).toBeCloseTo((Math.exp(-lambdaT) * lambdaT ** n) / factorial, 12);
            expect(terms[n]).toBeCloseTo(weight * bs[n]!, 12);
            expect(cumulative[n]).toBeCloseTo(terms.slice(0, n + 1).reduce((a, b) => a + b, 0), 12);
        });
        for (let n = 1; n < cumulative.length; n += 1) expect(cumulative[n]).toBeGreaterThanOrEqual(cumulative[n - 1]!);
        expect(Number(final["price"])).toBeCloseTo(cumulative.at(-1)!, 12);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(input);
        checkFrames(frames);
        const seen = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
