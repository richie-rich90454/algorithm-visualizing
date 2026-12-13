/**
 * td-lambda.test.ts - Independent trace replay, lambda endpoints, frame
 * shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./td-lambda";
import type { VisualFrame } from "@/types";

interface Input {
    states: number;
    episodes: number;
    alpha: number;
    gamma: number;
    lambda: number;
    terminalReward: number;
    stepReward: number;
}

/** Independent backward-view replay of TD(lambda). */
function reference(input: Input): number[] {
    const terminal = input.states - 1;
    const values = new Array<number>(input.states).fill(0);
    for (let episode = 0; episode < input.episodes; episode += 1) {
        const traces = new Array<number>(input.states).fill(0);
        let state = 0;
        while (state < terminal) {
            const next = state + 1;
            const reward = next === terminal ? input.terminalReward : input.stepReward;
            const delta = reward + input.gamma * (values[next] ?? 0) - (values[state] ?? 0);
            traces[state] = (traces[state] ?? 0) + 1;
            for (let index = 0; index < input.states; index += 1) {
                values[index] = (values[index] ?? 0) + input.alpha * delta * (traces[index] ?? 0);
            }
            for (let index = 0; index < input.states; index += 1) {
                traces[index] = input.gamma * input.lambda * (traces[index] ?? 0);
            }
            state = next;
        }
    }
    return values;
}

function checkFrames(frames: VisualFrame[], states: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(states);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(states - 1);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect((frame.meta["values"] as number[]).length).toBe(states);
        expect((frame.meta["traces"] as number[]).length).toBe(states);
        frame.entities.forEach((entity) => {
            expect(Number.isFinite(entity.y)).toBe(true);
            expect(entity.metadata["trace"]).toBeTypeOf("number");
        });
    });
}

describe("TD(lambda) with eligibility traces", () => {
    it("matches an independent backward-view replay", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.states);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta["values"] as number[];
        expected.forEach((value, index) => {
            expect(final[index]).toBeCloseTo(value, 12);
        });
    });

    it("reduces to TD(0) at lambda zero", () => {
        const input = { ...(mod.defaultInput as Input), lambda: 0 };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.states);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta["values"] as number[];
        expected.forEach((value, index) => {
            expect(final[index]).toBeCloseTo(value, 12);
        });
    });

    it("keeps traces nonnegative and values finite", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            for (const trace of frame.meta["traces"] as number[]) {
                expect(trace).toBeGreaterThanOrEqual(0);
            }
            for (const value of frame.meta["values"] as number[]) {
                expect(Number.isFinite(value)).toBe(true);
            }
        }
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
