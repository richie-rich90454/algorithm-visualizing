/**
 * random-fourier-features.test.ts - Independent kernel oracle, unbiasedness, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./random-fourier-features";
import type { VisualFrame } from "@/types";

interface Input {
    pair: [number, number];
    sigma: number;
    dim: number;
    seed: number;
}

function exactKernel(a: number, b: number, sigma: number): number {
    const d = a - b;
    return Math.exp(-(d * d) / (2 * sigma * sigma));
}

function checkFrames(frames: VisualFrame[], dim: number): void {
    expect(frames.length).toBe(dim * 5 + 2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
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

describe("Random Fourier Features", () => {
    it("reports the exact kernel and a self-consistent estimate", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.dim);
        const final = frames[frames.length - 1]!;
        expect(Number(final.meta["exact"])).toBeCloseTo(exactKernel(input.pair[0], input.pair[1], input.sigma), 12);
        const barSum = final.entities.reduce((acc, entity) => acc + Number(entity.value), 0);
        expect(Number(final.meta["estimate"])).toBeCloseTo(barSum, 12);
        expect(Number(final.meta["error"])).toBeCloseTo(barSum - Number(final.meta["exact"]), 12);
    });

    it("is unbiased on average across seeds", () => {
        const pair: [number, number] = [0.7, -0.4];
        const sigma = 1;
        const dim = 128;
        const target = exactKernel(pair[0], pair[1], sigma);
        const estimates: number[] = [];
        for (let seed = 1; seed <= 8; seed += 1) {
            const frames = [...mod.run({ pair, sigma, dim, seed })];
            estimates.push(Number(frames[frames.length - 1]!.meta["estimate"]));
        }
        const mean = estimates.reduce((a, b) => a + b, 0) / estimates.length;
        expect(Math.abs(mean - target)).toBeLessThan(0.08);
    });

    it("is deterministic for a fixed seed", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
