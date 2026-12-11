/**
 * wake-sleep-algorithm.test.ts - Local update equations, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wake-sleep-algorithm";
import type { VisualFrame } from "@/types";

interface Input {
    patterns: number[][];
    hidden: number;
    epochs: number;
    lr: number;
    seed: number;
}

function sigmoid(x: number): number {
    if (x >= 0) {
        return 1 / (1 + Math.exp(-x));
    }
    const e = Math.exp(x);
    return e / (1 + e);
}

function checkFrames(frames: VisualFrame[], visible: number, hidden: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2 * visible + hidden);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
}

describe("Wake-Sleep", () => {
    it("applies the exact generative update during wake", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const setup = frames[0]!.meta;
        checkFrames(frames, Number(setup["visible"]), Number(setup["hidden"]));

        const wakeUpdates = frames.filter((frame) => frame.codeLineNumber === 3);
        expect(wakeUpdates.length).toBeGreaterThan(0);
        for (const frame of wakeUpdates) {
            const lr = Number(frame.meta["lr"]);
            const hidden = frame.meta["hiddenState"] as number[];
            const visible = frame.meta["visible"] as number[];
            const reconstruction = frame.meta["reconstruction"] as number[];
            const before = frame.meta["generativeBefore"] as number[][];
            const after = frame.meta["generativeAfter"] as number[][];
            const biasBefore = frame.meta["generativeBiasBefore"] as number[];
            const biasAfter = frame.meta["generativeBiasAfter"] as number[];

            for (let i = 0; i < visible.length; i += 1) {
                let activation = biasBefore[i] ?? 0;
                for (let j = 0; j < hidden.length; j += 1) {
                    activation += (before[i]?.[j] ?? 0) * (hidden[j] ?? 0);
                }
                const expectedProbability = sigmoid(activation);
                expect(reconstruction[i]!).toBeCloseTo(expectedProbability, 5);
                const error = (visible[i] ?? 0) - expectedProbability;
                expect(biasAfter[i]!).toBeCloseTo((biasBefore[i] ?? 0) + lr * error, 5);
                for (let j = 0; j < hidden.length; j += 1) {
                    const expected = (before[i]?.[j] ?? 0) + lr * error * (hidden[j] ?? 0);
                    expect(after[i]?.[j]!).toBeCloseTo(expected, 5);
                }
            }
        }
    });

    it("applies the exact recognition update during sleep", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const sleepFrames = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(sleepFrames.length).toBeGreaterThan(0);
        for (const frame of sleepFrames) {
            const lr = Number(frame.meta["lr"]);
            const hiddenPrior = frame.meta["hiddenPrior"] as number[];
            const dreamed = frame.meta["dreamed"] as number[];
            const hiddenInference = frame.meta["hiddenInference"] as number[];
            const before = frame.meta["recognitionBefore"] as number[][];
            const after = frame.meta["recognitionAfter"] as number[][];
            const biasBefore = frame.meta["recognitionBiasBefore"] as number[];
            const biasAfter = frame.meta["recognitionBiasAfter"] as number[];

            for (let j = 0; j < hiddenPrior.length; j += 1) {
                let activation = biasBefore[j] ?? 0;
                for (let i = 0; i < dreamed.length; i += 1) {
                    activation += (before[j]?.[i] ?? 0) * (dreamed[i] ?? 0);
                }
                const expectedProbability = sigmoid(activation);
                expect(hiddenInference[j]!).toBeCloseTo(expectedProbability, 5);
                const error = (hiddenPrior[j] ?? 0) - expectedProbability;
                expect(biasAfter[j]!).toBeCloseTo((biasBefore[j] ?? 0) + lr * error, 5);
                for (let i = 0; i < dreamed.length; i += 1) {
                    const expected = (before[j]?.[i] ?? 0) + lr * error * (dreamed[i] ?? 0);
                    expect(after[j]?.[i]!).toBeCloseTo(expected, 5);
                }
            }
        }
    });

    it("keeps probabilities in range and is deterministic for a fixed seed", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.meta)).toEqual(b.map((frame) => frame.meta));

        for (const frame of a) {
            if (Array.isArray(frame.meta["reconstruction"])) {
                for (const value of frame.meta["reconstruction"] as number[]) {
                    expect(value).toBeGreaterThanOrEqual(0);
                    expect(value).toBeLessThanOrEqual(1);
                }
            }
            if (Array.isArray(frame.meta["hiddenInference"])) {
                for (const value of frame.meta["hiddenInference"] as number[]) {
                    expect(value).toBeGreaterThanOrEqual(0);
                    expect(value).toBeLessThanOrEqual(1);
                }
            }
        }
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
