/**
 * integrated-gradients.test.ts - Independent Riemann sum, completeness, contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./integrated-gradients";
import type { VisualFrame } from "@/types";

interface Input {
    input: number[];
    baseline: number[];
    weights: number[];
    steps: number;
}

/** Independent midpoint Riemann sum of the path gradient. */
function reference(input: Input): number[] {
    const { input: x, baseline, weights, steps } = input;
    return x.map((value, i) => {
        let average = 0;
        for (let k = 1; k <= steps; k += 1) {
            const alpha = (k - 0.5) / steps;
            const point = (baseline[i] ?? 0) + alpha * (value - (baseline[i] ?? 0));
            average += 2 * (weights[i] ?? 0) * point;
        }
        average /= steps;
        return (value - (baseline[i] ?? 0)) * average;
    });
}

function output(x: number[], weights: number[]): number {
    return x.reduce((sum, value, i) => sum + (weights[i] ?? 0) * value * value, 0);
}

function checkFrames(frames: VisualFrame[], dimensions: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.entities.length).toBe(dimensions);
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

describe("Integrated Gradients", () => {
    it("matches an independent Riemann sum of the path gradient", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.input.length);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        const attributions = final?.["attributions"] as number[];
        attributions.forEach((value, i) => expect(value).toBeCloseTo(expected[i] ?? 0, 12));
    });

    it("converges to the analytic integral and satisfies completeness", () => {
        const input = { ...(mod.defaultInput as Input), steps: 2000 };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const attributions = final?.["attributions"] as number[];
        attributions.forEach((value, i) => {
            const analytic =
                ((input.input[i] ?? 0) - (input.baseline[i] ?? 0)) *
                (input.weights[i] ?? 0) *
                ((input.input[i] ?? 0) + (input.baseline[i] ?? 0));
            expect(value).toBeCloseTo(analytic, 2);
        });
        const sum = attributions.reduce((total, value) => total + value, 0);
        const difference =
            output(input.input, input.weights) - output(input.baseline, input.weights);
        expect(sum).toBeCloseTo(difference, 2);
        expect(Number(final?.["attributionSum"])).toBeCloseTo(difference, 2);
    });

    it("is deterministic and terminates cleanly", () => {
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
