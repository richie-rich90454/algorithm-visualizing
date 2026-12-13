/**
 * linucb.test.ts - Independent replay, regret accounting, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./linucb";
import type { VisualFrame } from "@/types";

interface Input {
    rounds: number;
    alpha: number;
    armThetas: Array<[number, number]>;
    contexts: Array<[number, number]>;
}

/** Independent LinUCB replay written with plain arrays. */
function replay(input: Input) {
    const arms = input.armThetas.length;
    const a = Array.from({ length: arms }, () => [1, 0, 0, 1]);
    const b = Array.from({ length: arms }, () => [0, 0]);
    const chosen: number[] = [];
    let reward = 0;
    let regret = 0;
    for (let t = 0; t < input.rounds; t += 1) {
        const x = input.contexts[t % input.contexts.length]!;
        const scores: number[] = [];
        for (let arm = 0; arm < arms; arm += 1) {
            const [a00, a01, a10, a11] = a[arm]!;
            const det = a00 * a11 - a01 * a10;
            const i00 = a11 / det;
            const i01 = -a01 / det;
            const i10 = -a10 / det;
            const i11 = a00 / det;
            const theta0 = i00 * b[arm]![0]! + i01 * b[arm]![1]!;
            const theta1 = i10 * b[arm]![0]! + i11 * b[arm]![1]!;
            const variance = x[0] * (i00 * x[0] + i01 * x[1]) + x[1] * (i10 * x[0] + i11 * x[1]);
            scores.push(theta0 * x[0] + theta1 * x[1] + input.alpha * Math.sqrt(Math.max(0, variance)));
        }
        let best = 0;
        for (let arm = 1; arm < arms; arm += 1) {
            if (scores[arm]! > scores[best]!) best = arm;
        }
        chosen.push(best);
        const r = x[0] * input.armThetas[best]![0] + x[1] * input.armThetas[best]![1];
        const optimal = Math.max(...input.armThetas.map((theta) => x[0] * theta[0] + x[1] * theta[1]));
        reward += r;
        regret += optimal - r;
        const [a00, a01, a10, a11] = a[best]!;
        a[best] = [
            a00 + x[0] * x[0],
            a01 + x[0] * x[1],
            a10 + x[1] * x[0],
            a11 + x[1] * x[1],
        ];
        b[best] = [b[best]![0]! + r * x[0], b[best]![1]! + r * x[1]];
    }
    return { chosen, reward, regret };
}

function checkFrames(frames: VisualFrame[], arms: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (frame.meta["chosen"] === -1 || frame.codeLineNumber === 5) {
            expect(frame.entities.length).toBe(arms);
        }
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
    });
}

describe("LinUCB Contextual Bandit", () => {
    it("matches an independent replay of the chosen arms and regret", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.armThetas.length);
        const expected = replay(input);
        const choices = frames
            .filter((frame) => frame.codeLineNumber === 3)
            .map((frame) => Number(frame.meta["chosen"]));
        expect(choices).toEqual(expected.chosen);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["cumulativeReward"])).toBeCloseTo(expected.reward, 10);
        expect(Number(final?.["cumulativeRegret"])).toBeCloseTo(expected.regret, 10);
    });

    it("keeps the matrices symmetric and the regret nonnegative", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const matrices = frame.meta["matrices"] as number[][] | undefined;
            if (!matrices) continue;
            for (const entry of matrices) {
                expect(entry[1]).toBeCloseTo(entry[2]!, 12);
            }
            expect(Number(frame.meta["cumulativeRegret"])).toBeGreaterThanOrEqual(-1e-9);
        }
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta["chosen"]);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta["chosen"]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(26);
        expect(generator.next().done).toBe(true);
    });
});
