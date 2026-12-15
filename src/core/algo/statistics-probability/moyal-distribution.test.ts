/**
 * moyal-distribution.test.ts - Independent numerical-integration oracle,
 * moment checks, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./moyal-distribution";
import type { VisualFrame } from "@/types";

const SQRT_TWO_PI = Math.sqrt(2 * Math.PI);

function density(x: number): number {
    return Math.exp(-0.5 * (x + Math.exp(-x))) / SQRT_TWO_PI;
}

/** Integrate the density from a to b with the trapezoidal rule. */
function integrate(fn: (x: number) => number, a: number, b: number, intervals: number): number {
    const h = (b - a) / intervals;
    let sum = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const weight = i === 0 || i === intervals ? 0.5 : 1;
        sum += weight * fn(a + i * h);
    }
    return sum * h;
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Moyal Distribution", () => {
    it("matches numerically integrated cumulative probabilities", () => {
        const frames = [...mod.run({ min: -3, max: 8, points: 21 })];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        const xs = final?.meta["xs"] as number[];
        const cdfs = final?.meta["cdfs"] as number[];
        for (const index of [3, 9, 15]) {
            const x = xs[index] ?? 0;
            const oracle = integrate(density, -30, x, 6000);
            expect(cdfs[index]).toBeCloseTo(oracle, 4);
        }
    });

    it("has unit mass and the stated mean and variance", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1];
        const mass = integrate(density, -30, 60, 20000);
        const mean = integrate((x) => x * density(x), -30, 60, 20000);
        const second = integrate((x) => x * x * density(x), -30, 60, 20000);
        expect(mass).toBeCloseTo(1, 4);
        expect(mean).toBeCloseTo(Number(final?.meta["mean"]), 3);
        expect(second - mean * mean).toBeCloseTo(Number(final?.meta["variance"]), 2);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
