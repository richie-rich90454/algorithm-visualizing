/**
 * splitting-method.test.ts - Exact Irwin-Hall tail, estimator identity, shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./splitting-method";
import type { VisualFrame } from "@/types";

interface Input {
    dimensions: number;
    threshold: number;
    particles: number;
    p0: number;
    sweeps: number;
    bins: number;
    seed: number;
}

function factorial(n: number): number {
    let value = 1;
    for (let i = 2; i <= n; i += 1) value *= i;
    return value;
}

/** Exact tail of the sum of n uniforms for a threshold in [n - 1, n]. */
function exactTail(n: number, t: number): number {
    return Math.pow(n - t, n) / factorial(n);
}

function checkFrames(frames: VisualFrame[], particles: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const counts = frame.meta["counts"] as number[];
        expect(counts.reduce((a, b) => a + b, 0)).toBe(particles);
    });
}

describe("Splitting Method", () => {
    it("estimates the exact Irwin-Hall tail within Monte Carlo error", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.particles);
        const final = frames[frames.length - 1]!.meta;
        const estimate = Number(final["estimate"]);
        const exact = exactTail(input.dimensions, input.threshold);
        expect(exact).toBeGreaterThan(0);
        expect(estimate / exact).toBeGreaterThan(0.4);
        expect(estimate / exact).toBeLessThan(2.5);
    });

    it("factors the estimate into the level probabilities", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        const levels = final["levels"] as number[];
        const p0 = input.p0;
        const estimate = Number(final["estimate"]);
        const finalFraction = Number(final["finalFraction"]);
        expect(levels.length).toBeGreaterThan(1);
        for (let i = 1; i < levels.length; i += 1) {
            expect(levels[i]!).toBeGreaterThanOrEqual(levels[i - 1]!);
        }
        expect(levels[levels.length - 1]!).toBeGreaterThanOrEqual(input.threshold);
        expect(estimate).toBeCloseTo(Math.pow(p0, levels.length - 1) * finalFraction, 15);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
