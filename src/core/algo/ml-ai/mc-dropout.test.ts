/**
 * mc-dropout.test.ts - Deterministic limit, running statistics, frame contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./mc-dropout";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    hiddenWeights: number[][];
    hiddenBias: number[];
    outputWeights: number[];
    outputBias: number;
    dropoutRate: number;
    samples: number;
    seed: number;
}

/** Deterministic forward pass with no dropout. */
function deterministic(input: Input): number {
    const pre = input.hiddenWeights.map(
        (row, unit) =>
            (input.hiddenBias[unit] ?? 0) +
            row.reduce((sum, weight, index) => sum + weight * (input.x[index] ?? 0), 0),
    );
    const hidden = pre.map((value) => Math.max(0, value));
    return hidden.reduce(
        (sum, value, unit) => sum + value * (input.outputWeights[unit] ?? 0),
        input.outputBias,
    );
}

/** Two-pass mean and unbiased variance. */
function meanAndVariance(values: number[]): { mean: number; variance: number } {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance =
        values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, values.length - 1);
    return { mean, variance };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Monte Carlo Dropout", () => {
    it("reduces to the deterministic network when the dropout rate is zero", () => {
        const input = { ...(mod.defaultInput as Input), dropoutRate: 0, samples: 8 };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const expected = deterministic(input);
        expect(Number(final?.["mean"])).toBeCloseTo(expected, 12);
        expect(Number(final?.["variance"])).toBeCloseTo(0, 12);
        for (const output of final?.["outputs"] as number[]) {
            expect(output).toBeCloseTo(expected, 12);
        }
    });

    it("maintains the running mean and variance of the pass outputs", () => {
        const input = { ...(mod.defaultInput as Input), samples: 12 };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const outputs = final?.["outputs"] as number[];
        expect(outputs.length).toBe(12);
        const expected = meanAndVariance(outputs);
        expect(Number(final?.["mean"])).toBeCloseTo(expected.mean, 12);
        expect(Number(final?.["variance"])).toBeCloseTo(expected.variance, 12);
        expect(Number(final?.["std"])).toBeCloseTo(Math.sqrt(expected.variance), 12);
        expect(expected.variance).toBeGreaterThan(0);
    });

    it("averages toward the deterministic output and is seed-deterministic", () => {
        const input = { ...(mod.defaultInput as Input), samples: 400 };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["mean"])).toBeCloseTo(deterministic(input), 1);

        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(second).toBe(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
