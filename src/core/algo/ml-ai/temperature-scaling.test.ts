/**
 * temperature-scaling.test.ts - Brute-force grid oracle, calibration formula,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./temperature-scaling";
import type { VisualFrame } from "@/types";

interface Input {
    logits: number[][];
    labels: number[];
}

/** Independent softmax written directly from the log-sum-exp identity. */
function probabilities(row: number[], temperature: number): number[] {
    const shifted = row.map((value) => value / temperature);
    const max = Math.max(...shifted);
    let denominator = 0;
    for (const value of shifted) {
        denominator += Math.exp(value - max);
    }
    return shifted.map((value) => Math.exp(value - max) / denominator);
}

/** Independent negative log-likelihood. */
function nll(input: Input, temperature: number): number {
    let total = 0;
    input.logits.forEach((row, index) => {
        total -= Math.log(probabilities(row, temperature)[input.labels[index] ?? 0] ?? 1e-15);
    });
    return total / input.logits.length;
}

/** Independent expected calibration error with five equal-width bins. */
function ece(input: Input, temperature: number): number {
    const bins = 5;
    const count = new Array<number>(bins).fill(0);
    const confidence = new Array<number>(bins).fill(0);
    const correct = new Array<number>(bins).fill(0);
    input.logits.forEach((row, index) => {
        const probs = probabilities(row, temperature);
        let predicted = 0;
        probs.forEach((value, cls) => {
            if (value > (probs[predicted] ?? 0)) {
                predicted = cls;
            }
        });
        const confidenceValue = probs[predicted] ?? 0;
        const bin = Math.min(bins - 1, Math.floor(confidenceValue * bins));
        count[bin] = (count[bin] ?? 0) + 1;
        confidence[bin] = (confidence[bin] ?? 0) + confidenceValue;
        correct[bin] = (correct[bin] ?? 0) + (predicted === (input.labels[index] ?? 0) ? 1 : 0);
    });
    let total = 0;
    count.forEach((n, bin) => {
        if (n > 0) {
            total += (n / input.logits.length) * Math.abs((correct[bin] ?? 0) / n - (confidence[bin] ?? 0) / n);
        }
    });
    return total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.entities.length).toBe(5);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number.isFinite(Number(frame.meta["nll"]))).toBe(true);
    });
}

describe("Temperature Scaling", () => {
    it("finds the same grid optimum as a brute-force sweep", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const grid = Array.from({ length: 26 }, (_value, index) => Number((0.5 + index * 0.1).toFixed(2)));
        let best = grid[0] ?? 1;
        for (const temperature of grid) {
            if (nll(input, temperature) < nll(input, best)) {
                best = temperature;
            }
        }
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["temperature"])).toBeCloseTo(best, 10);
        expect(Number(final?.["nll"])).toBeCloseTo(nll(input, best), 10);
    });

    it("never increases the negative log-likelihood", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["nll"])).toBeLessThanOrEqual(Number(final?.["baselineNll"]) + 1e-12);
    });

    it("reports a calibration error consistent with the reliability table", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const temperature = Number(final?.["temperature"]);
        expect(Number(final?.["ece"])).toBeCloseTo(ece(input, temperature), 8);
    });

    it("preserves the argmax at every temperature", () => {
        const input = mod.defaultInput as Input;
        for (const temperature of [0.5, 1, 2, 5]) {
            input.logits.forEach((row) => {
                const base = probabilities(row, 1);
                const scaled = probabilities(row, temperature);
                const argmax = (values: number[]): number =>
                    values.reduce((best, value, index) => (value > (values[best] ?? 0) ? index : best), 0);
                expect(argmax(scaled)).toBe(argmax(base));
            });
        }
    });

    it("is deterministic and terminates cleanly", () => {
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
