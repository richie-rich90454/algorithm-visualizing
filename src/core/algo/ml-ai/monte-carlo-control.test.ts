/**
 * monte-carlo-control.test.ts - Averaged-return oracle, greedy policy, frames,
 * determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./monte-carlo-control";
import type { VisualFrame } from "@/types";

type Input = { episodes: number; gamma: number; epsilon: number; seed: number };

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(10);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function mean(values: number[]): number {
    return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

describe("Monte Carlo Control", () => {
    it("reports Q as the mean of the recorded first-visit returns", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const q = final?.["q"] as number[][];
        const recorded = final?.["returns"] as number[][][];
        for (let state = 0; state < q.length; state += 1) {
            for (let action = 0; action < q[state]!.length; action += 1) {
                const list = recorded[state]![action]!;
                expect(q[state]![action]).toBeCloseTo(mean(list), 5);
            }
        }
    });

    it("keeps the policy greedy with respect to Q", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const q = final?.["q"] as number[][];
        const policy = final?.["policy"] as number[];
        for (let state = 0; state < q.length; state += 1) {
            const expected = q[state]![1]! > q[state]![0]! ? 1 : 0;
            expect(policy[state]).toBe(expected);
        }
    });

    it("learns to leave the corridor quickly from both ends", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run({ ...input, episodes: 300 })];
        checkFrames(frames);
        const policy = frames[frames.length - 1]?.meta["policy"] as number[];
        expect(policy[1]).toBe(0);
        expect(policy[3]).toBe(1);
    });

    it("is deterministic for a fixed seed", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(first.length).toBe(second.length);
        expect(first[first.length - 1]?.meta).toEqual(second[second.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
