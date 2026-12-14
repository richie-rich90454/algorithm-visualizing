/**
 * random-network-distillation.test.ts - Independent forward pass from the
 * reported weights, monotone reward drop, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./random-network-distillation";
import type { VisualFrame } from "@/types";

interface Input {
    states: number[][];
    epochs: number;
    learningRate: number;
    hidden: number;
}

interface Network {
    w1: number[][];
    b1: number[];
    w2: number[][];
    b2: number[];
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n + 1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

function unpack(flat: number[], inputDim: number, hidden: number, outputDim: number): Network {
    let cursor = 0;
    const take = (): number => {
        const value = flat[cursor] ?? 0;
        cursor += 1;
        return value;
    };
    const w1 = Array.from({ length: hidden }, () => Array.from({ length: inputDim }, take));
    const b1 = Array.from({ length: hidden }, take);
    const w2 = Array.from({ length: outputDim }, () => Array.from({ length: hidden }, take));
    const b2 = Array.from({ length: outputDim }, take);
    return { w1, b1, w2, b2 };
}

function forward(net: Network, x: number[]): number[] {
    const hidden = net.w1.map((row, i) => {
        let sum = net.b1[i] ?? 0;
        row.forEach((weight, j) => {
            sum += weight * (x[j] ?? 0);
        });
        return Math.tanh(sum);
    });
    return net.w2.map((row, k) => {
        let sum = net.b2[k] ?? 0;
        row.forEach((weight, i) => {
            sum += weight * (hidden[i] ?? 0);
        });
        return sum;
    });
}

describe("Random Network Distillation", () => {
    it("recomputes every reward from the reported weights", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.states.length);
        const dim = input.states[0]!.length;
        for (const frame of frames) {
            const target = unpack(frame.meta["targetWeights"] as number[], dim, input.hidden, 3);
            const predictor = unpack(frame.meta["predictorWeights"] as number[], dim, input.hidden, 3);
            const rewards = frame.meta["rewards"] as number[];
            input.states.forEach((state, index) => {
                const expected = forward(target, state);
                const actual = forward(predictor, state);
                const error = expected.reduce((sum, value, k) => sum + (value - actual[k]!) ** 2, 0);
                expect(rewards[index]).toBeCloseTo(error, 12);
                expect(rewards[index]).toBeGreaterThanOrEqual(0);
            });
            const mean = rewards.reduce((sum, value) => sum + value, 0) / rewards.length;
            expect(Number(frame.meta["meanReward"])).toBeCloseTo(mean, 12);
        }
    });

    it("leaves the target fixed and lowers the mean reward", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const firstTarget = frames[0]?.meta["targetWeights"];
        for (const frame of frames) {
            expect(frame.meta["targetWeights"]).toEqual(firstTarget);
        }
        const first = Number(frames[0]?.meta["meanReward"]);
        const last = Number(frames[frames.length - 1]?.meta["meanReward"]);
        expect(last).toBeLessThan(first);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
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
