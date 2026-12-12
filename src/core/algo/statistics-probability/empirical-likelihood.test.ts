/**
 * empirical-likelihood.test.ts - Bisection oracle for the multiplier, profile
 * weight constraints, interval sanity, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./empirical-likelihood";
import type { VisualFrame } from "@/types";

interface Input {
    sample: number[];
    level: number;
    grid: number;
    newton: number;
}

/** Independent oracle: bisection on the multiplier, then the ratio. */
function oracle(x: number[], mu: number): { lambda: number; ratio: number } {
    const low = Math.min(...x);
    const high = Math.max(...x);
    let lo = -0.999 / (high - mu);
    let hi = 0.999 / (mu - low);
    const score = (lambda: number): number =>
        x.reduce((sum, xi) => sum + (xi - mu) / (1 + lambda * (xi - mu)), 0);
    for (let i = 0; i < 200; i += 1) {
        const mid = (lo + hi) / 2;
        if (score(mid) > 0) lo = mid;
        else hi = mid;
    }
    const lambda = (lo + hi) / 2;
    const ratio = 2 * x.reduce((sum, xi) => sum + Math.log(1 + lambda * (xi - mu)), 0);
    return { lambda, ratio };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(20);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Empirical Likelihood", () => {
    it("matches an independent bisection solution at every candidate mean", () => {
        const input = mod.defaultInput as Input;
        const x = [...input.sample].sort((a, b) => a - b);
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finals = frames.filter((frame) => frame.codeLineNumber === 5);
        expect(finals.length).toBe(input.grid);
        for (const frame of finals) {
            const mu = Number(frame.meta["mu"]);
            const expected = oracle(x, mu);
            expect(Number(frame.meta["ratio"])).toBeCloseTo(expected.ratio, 5);
            expect(Number(frame.meta["lambda"])).toBeCloseTo(expected.lambda, 5);
        }
    });

    it("produces profile weights that sum to one and carry the candidate mean", () => {
        const input = mod.defaultInput as Input;
        const x = [...input.sample].sort((a, b) => a - b);
        const frames = [...mod.run(input)];
        for (const frame of frames.filter((f) => f.codeLineNumber === 4)) {
            const mu = Number(frame.meta["mu"]);
            const weights = frame.meta["weights"] as number[];
            expect(weights.length).toBe(x.length);
            expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
            const carried = weights.reduce((sum, weight, index) => sum + weight * x[index]!, 0);
            expect(carried).toBeCloseTo(mu, 4);
            expect(weights.every((weight) => weight > 0)).toBe(true);
        }
    });

    it("contains the sample mean inside the reported interval", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const interval = frames[frames.length - 1]!.meta["interval"] as number[];
        const sampleMean = Number(frames[frames.length - 1]!.meta["sampleMean"]);
        expect(interval[0]!).toBeLessThanOrEqual(sampleMean);
        expect(interval[1]!).toBeGreaterThanOrEqual(sampleMean);
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
