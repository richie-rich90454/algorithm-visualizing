/**
 * exp3.test.ts - Probability identities, regret, frames, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./exp3";
import type { VisualFrame } from "@/types";

interface Input {
    arms: number;
    rounds: number;
    gamma: number;
    seed: number;
}

function independentProbabilities(weights: number[], gamma: number): number[] {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const arms = weights.length;
    return weights.map((weight) => ((1 - gamma) * weight) / total + gamma / arms);
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(input.arms);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const probabilities = frame.meta["probabilities"] as number[];
        expect(probabilities.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 10);
        for (const probability of probabilities) {
            expect(probability).toBeGreaterThanOrEqual(input.gamma / input.arms - 1e-12);
        }
    });
}

describe("EXP3 Adversarial Bandit", () => {
    it("computes the mixed probabilities from the weights exactly", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        for (const frame of frames) {
            const line = frame.codeLineNumber ?? -1;
            if (line === 3) {
                continue;
            }
            const weights = frame.meta["weights"] as number[];
            const probabilities = frame.meta["probabilities"] as number[];
            const expected = independentProbabilities(weights, input.gamma);
            expected.forEach((value, index) => {
                expect(probabilities[index]).toBeCloseTo(value, 10);
            });
        }
    });

    it("reports regret as the best fixed arm minus the chosen reward", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const totals = final?.["totals"] as number[];
        const chosenTotal = Number(final?.["chosenTotal"]);
        const best = Math.max(...totals);
        expect(Number(final?.["regret"])).toBeCloseTo(best - chosenTotal, 10);
        expect(Number(final?.["best"])).toBe(totals.indexOf(best));
    });

    it("is deterministic and terminates", () => {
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
