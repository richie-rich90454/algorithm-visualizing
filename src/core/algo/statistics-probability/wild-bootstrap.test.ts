/**
 * wild-bootstrap.test.ts - Independent least squares replay, weight signs,
 * interval endpoints, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wild-bootstrap";
import type { VisualFrame } from "@/types";

interface Input {
    xs: number[];
    ys: number[];
    resamples: number;
    seed: number;
    alpha: number;
}

function fit(xs: number[], ys: number[]): { slope: number; intercept: number; residuals: number[] } {
    const n = xs.length;
    const xMean = xs.reduce((sum, value) => sum + value, 0) / n;
    const yMean = ys.reduce((sum, value) => sum + value, 0) / n;
    let sxx = 0;
    let sxy = 0;
    xs.forEach((x, index) => {
        sxx += (x - xMean) ** 2;
        sxy += (x - xMean) * ((ys[index] ?? 0) - yMean);
    });
    const slope = sxx === 0 ? 0 : sxy / sxx;
    const intercept = yMean - slope * xMean;
    return { slope, intercept, residuals: ys.map((y, index) => y - (intercept + slope * (xs[index] ?? 0))) };
}

function checkFrames(frames: VisualFrame[], resamples: number): void {
    expect(frames.length).toBeGreaterThan(resamples);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect((frame.meta["slopes"] as number[]).length).toBeLessThanOrEqual(resamples);
    });
}

describe("wild bootstrap", () => {
    it("replays every bootstrap slope from the recorded weights", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.resamples);
        const final = frames[frames.length - 1]?.meta;
        const base = fit(input.xs, input.ys);
        expect(Number(final?.["slopeHat"])).toBeCloseTo(base.slope, 12);
        expect(Number(final?.["interceptHat"])).toBeCloseTo(base.intercept, 12);
        const weights = final?.["weightsHistory"] as number[][];
        const slopes = final?.["slopes"] as number[];
        expect(weights.length).toBe(input.resamples);
        expect(slopes.length).toBe(input.resamples);
        weights.forEach((row, replicate) => {
            const yStar = input.xs.map(
                (x, index) =>
                    base.intercept + base.slope * x + (base.residuals[index] ?? 0) * (row[index] ?? 0),
            );
            expect(fit(input.xs, yStar).slope).toBeCloseTo(slopes[replicate] ?? 0, 12);
        });
    });

    it("uses only Rademacher weights and reports the percentile interval", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const weights = final?.["weightsHistory"] as number[][];
        for (const row of weights) {
            for (const weight of row) {
                expect(Math.abs(weight)).toBe(1);
            }
        }
        const slopes = [...(final?.["slopes"] as number[])].sort((a, b) => a - b);
        const lowerIndex = Math.min(slopes.length - 1, Math.floor((input.alpha / 2) * slopes.length));
        const upperIndex = Math.max(
            0,
            Math.min(slopes.length - 1, Math.ceil((1 - input.alpha / 2) * slopes.length) - 1),
        );
        expect(Number(final?.["ciLower"])).toBeCloseTo(slopes[lowerIndex] ?? 0, 12);
        expect(Number(final?.["ciUpper"])).toBeCloseTo(slopes[upperIndex] ?? 0, 12);
        expect(Number(final?.["ciLower"])).toBeLessThanOrEqual(Number(final?.["ciUpper"]));
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
