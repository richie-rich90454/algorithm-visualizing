/**
 * guided-advantage-estimation.test.ts - Brute-force discounted TD sum, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./guided-advantage-estimation";
import type { VisualFrame } from "@/types";

interface Input {
    rewards: number[];
    values: number[];
    gamma: number;
    lambda: number;
}

/** Explicit O(T^2) sum of discounted TD errors, independent of the recursion. */
function bruteForce(input: Input): number[] {
    const T = input.rewards.length;
    const deltas = input.rewards.map(
        (reward, t) => reward + input.gamma * (input.values[t + 1] ?? 0) - (input.values[t] ?? 0),
    );
    return deltas.map((_delta, t) => {
        let sum = 0;
        let weight = 1;
        for (let k = t; k < T; k += 1) {
            sum += weight * (deltas[k] ?? 0);
            weight *= input.gamma * input.lambda;
        }
        return sum;
    });
}

function checkFrames(frames: VisualFrame[], steps: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3 * steps);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Generalized Advantage Estimation", () => {
    it("matches the explicit discounted sum of TD errors", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.rewards.length);
        const expected = bruteForce(input);
        const final = frames[frames.length - 1]!.meta["advantages"] as number[];
        for (let t = 0; t < expected.length; t += 1) {
            expect(final[t]!).toBeCloseTo(expected[t]!, 10);
        }
    });

    it("reduces to the one-step TD error when lambda is zero", () => {
        const input: Input = { rewards: [1, -2, 3], values: [0.5, 1, -1, 2], gamma: 0.7, lambda: 0 };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        const deltas = final["deltas"] as number[];
        const advantages = final["advantages"] as number[];
        expect(advantages).toEqual(deltas);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("handles an empty reward sequence", () => {
        const frames = [...mod.run({ rewards: [], values: [], gamma: 0.9, lambda: 0.8 })];
        expect(frames[frames.length - 1]!.meta["advantages"]).toEqual([]);
        expect(frames[frames.length - 1]!.codeLineNumber).toBe(6);
    });
});
