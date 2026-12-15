/**
 * accelerated-failure-time.test.ts - Normal-equation oracle, recovery, shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./accelerated-failure-time";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

describe("Accelerated Failure Time", () => {
    it("matches least squares solved by Cramer's rule", () => {
        const frames = [...mod.run({ n: 40, beta0: 0.5, beta1: 0.8, sigma: 0.4, seed: 5 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const xs = final.meta["xs"] as number[];
        const ys = final.meta["logTimes"] as number[];
        const n = xs.length;
        const sx = xs.reduce((a, b) => a + b, 0);
        const sy = ys.reduce((a, b) => a + b, 0);
        const sxx = xs.reduce((a, b) => a + b * b, 0);
        const sxy = xs.reduce((a, x, i) => a + x * (ys[i] ?? 0), 0);
        const det = n * sxx - sx * sx;
        const slope = (n * sxy - sx * sy) / det;
        const intercept = (sy - slope * sx) / n;
        expect(Number(final.meta["slope"])).toBeCloseTo(slope, 10);
        expect(Number(final.meta["intercept"])).toBeCloseTo(intercept, 10);
        const sse = ys.reduce((a, y, i) => {
            const r = y - (intercept + slope * (xs[i] ?? 0));
            return a + r * r;
        }, 0);
        expect(Number(final.meta["sigmaHat"])).toBeCloseTo(Math.sqrt(sse / (n - 2)), 10);
    });

    it("converts the slope into a positive time ratio", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const slope = Number(final.meta["slope"]);
        expect(Number(final.meta["timeRatio"])).toBeCloseTo(Math.exp(slope), 12);
        expect(Number(final.meta["timeRatio"])).toBeGreaterThan(0);
    });

    it("recovers the true slope within sampling error", () => {
        const frames = [...mod.run({ n: 60, beta0: 1, beta1: -0.6, sigma: 0.3, seed: 8 })];
        checkFrames(frames);
        const slope = Number(frames[frames.length - 1]?.meta["slope"]);
        expect(Math.abs(slope + 0.6)).toBeLessThan(0.3);
    });

    it("is deterministic for a fixed seed", () => {
        const input = { n: 30, beta0: 0.2, beta1: 0.5, sigma: 0.5, seed: 3 };
        const a = [...mod.run(input)];
        const b = [...mod.run(input)];
        expect(a[a.length - 1]?.meta["slope"]).toBe(b[b.length - 1]?.meta["slope"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
