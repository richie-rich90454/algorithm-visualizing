/**
 * option-critic.test.ts - independent policy and termination oracle, invariants,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./option-critic";
import type { VisualFrame } from "@/types";

interface Input {
    q: number[][][];
    policy: number[][][];
    beta: number[][];
    optionProb: number[][];
    state: number;
    alpha: number;
    alphaBeta: number;
}

function oracle(input: Input) {
    const s = input.state;
    const q = input.q[s] ?? [];
    const pi = input.policy[s] ?? [];
    const beta = input.beta[s] ?? [];
    const weights = input.optionProb[s] ?? [];
    const weightSum = weights.reduce((sum, value) => sum + value, 0) || 1;
    const normalized = weights.map((value) => value / weightSum);
    const optionValue = q.map((row, option) => row.reduce((sum, value, action) => sum + value * (pi[option]?.[action] ?? 0), 0));
    const stateValue = optionValue.reduce((sum, value, option) => sum + value * (normalized[option] ?? 0), 0);
    const updatedPolicy = pi.map((row, option) => {
        const raw = row.map((value, action) => value * Math.exp(input.alpha * ((q[option]?.[action] ?? 0) - (optionValue[option] ?? 0))));
        const total = raw.reduce((sum, value) => sum + value, 0) || 1;
        return raw.map((value) => value / total);
    });
    const updatedBeta = beta.map((value, option) => Math.min(1, Math.max(0, value - input.alphaBeta * ((optionValue[option] ?? 0) - stateValue) * (1 - value))));
    return { normalized, optionValue, stateValue, updatedPolicy, updatedBeta };
}

function checkFrames(frames: VisualFrame[], options: number, actions: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(options * (3 * actions + 2) + 1);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Option-Critic", () => {
    it("matches an independent policy and termination oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const options = (input.q[input.state] ?? []).length;
        const actions = (input.q[input.state]?.[0] ?? []).length;
        checkFrames(frames, options, actions);

        const final = frames.at(-1)?.meta;
        const expected = oracle(input);
        expect(Number(final?.["stateValue"])).toBeCloseTo(expected.stateValue, 9);
        const optionValue = final?.["optionValue"] as number[];
        optionValue.forEach((value, option) => expect(value).toBeCloseTo(expected.optionValue[option] ?? 0, 9));
        const policy = final?.["updatedPolicy"] as number[][];
        policy.forEach((row, option) => row.forEach((value, action) => expect(value).toBeCloseTo(expected.updatedPolicy[option]?.[action] ?? 0, 9)));
        const beta = final?.["updatedBeta"] as number[];
        beta.forEach((value, option) => expect(value).toBeCloseTo(expected.updatedBeta[option] ?? 0, 9));
    });

    it("keeps policies normalized and terminations in the unit interval", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const policy = frames.at(-1)?.meta["updatedPolicy"] as number[][];
        const beta = frames.at(-1)?.meta["updatedBeta"] as number[];
        policy.forEach((row) => expect(row.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 9));
        beta.forEach((value) => {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
        });
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
