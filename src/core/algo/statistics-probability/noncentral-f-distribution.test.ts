/**
 * noncentral-f-distribution.test.ts - Monte Carlo oracle, frame shape, mixture
 * invariants, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./noncentral-f-distribution";
import type { VisualFrame } from "@/types";

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function normal(rand: () => number): number {
    const u = Math.max(rand(), 1e-12);
    const v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Draw one noncentral F sample by its chi-square ratio definition. */
function sampleNoncentralF(rand: () => number, nu1: number, nu2: number, lambda: number): number {
    const shift = Math.sqrt(lambda);
    let numerator = (normal(rand) + shift) ** 2;
    for (let i = 1; i < nu1; i += 1) numerator += normal(rand) ** 2;
    let denominator = 0;
    for (let i = 0; i < nu2; i += 1) denominator += normal(rand) ** 2;
    return (numerator / nu1) / (denominator / nu2);
}

function checkFrames(frames: VisualFrame[]): void {
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Noncentral F distribution", () => {
    it("builds a normalized Poisson mixture", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const weights = frames[2]?.meta["weights"] as number[];
        expect(weights[0]).toBeCloseTo(Math.exp(-1.5), 12);
        const total = weights.reduce((sum, value) => sum + value, 0);
        expect(total).toBeCloseTo(1, 10);
        weights.forEach((value) => expect(value).toBeGreaterThan(0));
    });

    it("produces a nonnegative density and a monotone partial CDF", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames.at(-1)!;
        const density = final.meta["density"] as number[];
        const cdf = final.meta["cdf"] as number[];
        density.forEach((value) => expect(value).toBeGreaterThanOrEqual(0));
        for (let i = 1; i < cdf.length; i += 1) {
            expect(cdf[i]!).toBeGreaterThanOrEqual(cdf[i - 1]!);
        }
        expect(cdf.at(-1)!).toBeLessThanOrEqual(1 + 1e-9);
    });

    it("matches a Monte Carlo estimate of the mean and the CDF", () => {
        const input = mod.defaultInput as { nu1: number; nu2: number; lambda: number };
        const frames = [...mod.run(input)];
        const final = frames.at(-1)!;
        const grid = final.meta["grid"] as number[];
        const cdf = final.meta["cdf"] as number[];
        const mean = Number(final.meta["mean"]);
        expect(mean).toBeCloseTo((input.nu2 * (input.nu1 + input.lambda)) / (input.nu1 * (input.nu2 - 2)), 12);

        const rand = mulberry32(20240607);
        const samples = 60000;
        let sum = 0;
        let below = 0;
        const probeIndex = Math.floor(grid.length / 2);
        const probe = grid[probeIndex]!;
        for (let i = 0; i < samples; i += 1) {
            const value = sampleNoncentralF(rand, input.nu1, input.nu2, input.lambda);
            sum += value;
            if (value <= probe) below += 1;
        }
        expect(Math.abs(sum / samples - mean)).toBeLessThan(0.15);
        expect(Math.abs(below / samples - cdf[probeIndex]!)).toBeLessThan(0.02);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
