/**
 * bland-altman-analysis.test.ts - Independent statistics, frames, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bland-altman-analysis";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], pairs: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeLessThanOrEqual(pairs);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Bland-Altman Analysis", () => {
    it("matches independently computed bias, spread, limits, and slope", () => {
        const input = mod.defaultInput as { pairs: Array<[number, number]> };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.pairs.length);
        const differences = input.pairs.map(([a, b]) => a - b);
        const means = input.pairs.map(([a, b]) => (a + b) / 2);
        const n = differences.length;
        const bias = differences.reduce((sum, value) => sum + value, 0) / n;
        const sd = Math.sqrt(
            differences.reduce((sum, value) => sum + (value - bias) ** 2, 0) / (n - 1),
        );
        const meanOfMeans = means.reduce((sum, value) => sum + value, 0) / n;
        let covariance = 0;
        let variance = 0;
        for (let index = 0; index < n; index += 1) {
            covariance += ((means[index] ?? 0) - meanOfMeans) * ((differences[index] ?? 0) - bias);
            variance += ((means[index] ?? 0) - meanOfMeans) ** 2;
        }
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["n"])).toBe(n);
        expect(Number(final?.["bias"])).toBeCloseTo(bias, 12);
        expect(Number(final?.["sd"])).toBeCloseTo(sd, 12);
        expect(Number(final?.["lower"])).toBeCloseTo(bias - 1.96 * sd, 12);
        expect(Number(final?.["upper"])).toBeCloseTo(bias + 1.96 * sd, 12);
        expect(Number(final?.["slope"])).toBeCloseTo(covariance / variance, 12);
    });

    it("keeps the limits symmetric around the bias", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const meta = frame.meta;
            if (typeof meta["lower"] === "number" && typeof meta["upper"] === "number") {
                expect((Number(meta["lower"]) + Number(meta["upper"])) / 2).toBeCloseTo(
                    Number(meta["bias"]),
                    12,
                );
            }
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
