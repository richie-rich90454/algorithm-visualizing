/**
 * holevo-bound.test.ts - Independent entropy and mutual-information oracle,
 * bound property, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./holevo-bound";
import type { VisualFrame } from "@/types";

function entropyOfMatrix(rho00: number, rho01: number, rho11: number): number {
    const trace = rho00 + rho11;
    const determinant = rho00 * rho11 - rho01 * rho01;
    const root = Math.sqrt(Math.max(0, trace * trace - 4 * determinant));
    const eigenvalues = [(trace + root) / 2, (trace - root) / 2].map((value) => Math.max(0, value));
    return eigenvalues.reduce(
        (sum, value) => (value > 1e-12 ? sum - value * Math.log2(value) : sum),
        0,
    );
}

function reference(states: number[][], probabilities: number[]): { chi: number; measured: number } {
    const normalized = states.map((state) => {
        const norm = Math.hypot(state[0]!, state[1]!);
        return [state[0]! / norm, state[1]! / norm];
    });
    const total = probabilities.reduce((sum, value) => sum + value, 0);
    const priors = probabilities.map((value) => value / total);
    let rho00 = 0;
    let rho01 = 0;
    let rho11 = 0;
    for (let index = 0; index < normalized.length; index += 1) {
        const [a, b] = normalized[index]! as [number, number];
        rho00 += priors[index]! * a * a;
        rho01 += priors[index]! * a * b;
        rho11 += priors[index]! * b * b;
    }
    const chi = entropyOfMatrix(rho00, rho01, rho11);
    const branch = [0, 0];
    for (let index = 0; index < normalized.length; index += 1) {
        const [a, b] = normalized[index]! as [number, number];
        branch[0] = branch[0]! + priors[index]! * a * a;
        branch[1] = branch[1]! + priors[index]! * b * b;
    }
    let measured = 0;
    for (let index = 0; index < normalized.length; index += 1) {
        const [a, b] = normalized[index]! as [number, number];
        const outcomes = [a * a, b * b];
        for (let outcome = 0; outcome < 2; outcome += 1) {
            const joint = priors[index]! * outcomes[outcome]!;
            const marginal = branch[outcome]!;
            if (joint > 1e-12 && marginal > 1e-12) {
                measured += joint * Math.log2(joint / (priors[index]! * marginal));
            }
        }
    }
    return { chi, measured: Math.max(0, measured) };
}

function checkFrames(frames: VisualFrame[], states: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(states + 1);
        expect(frame.meta["cols"]).toBe(5);
        expect(frame.entities.length).toBe((states + 1) * 5);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("HolevoBound", () => {
    it("matches an independent entropy and mutual-information computation", () => {
        const defaultInput = mod.defaultInput as { states: number[][]; probabilities: number[] };
        const cases = [
            { states: defaultInput.states, probabilities: defaultInput.probabilities },
            {
                states: [
                    [1, 0],
                    [0, 1],
                ],
                probabilities: [0.5, 0.5],
            },
            {
                states: [
                    [1, 0],
                    [1, 0],
                    [1, 0],
                ],
                probabilities: [1, 1, 1],
            },
            {
                states: [
                    [1, 0],
                    [0.6, 0.8],
                    [0.8, 0.6],
                    [-1, 0],
                ],
                probabilities: [0.4, 0.1, 0.25, 0.25],
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.states.length);
            const expected = reference(testCase.states, testCase.probabilities);
            const final = frames[frames.length - 1]!;
            expect(Number(final.meta["chi"])).toBeCloseTo(expected.chi, 9);
            expect(Number(final.meta["measured"])).toBeCloseTo(expected.measured, 9);
        }
    });

    it("keeps chi nonnegative, at most one for a qubit, and above the measured information", () => {
        const cases = [
            mod.defaultInput,
            {
                states: [
                    [1, 0],
                    [0, 1],
                ],
                probabilities: [0.5, 0.5],
            },
            {
                states: [
                    [1, 0],
                    [0.6, 0.8],
                ],
                probabilities: [0.9, 0.1],
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            const final = frames[frames.length - 1]!;
            const chi = Number(final.meta["chi"]);
            const measured = Number(final.meta["measured"]);
            expect(chi).toBeGreaterThanOrEqual(-1e-12);
            expect(chi).toBeLessThanOrEqual(1 + 1e-9);
            expect(measured).toBeLessThanOrEqual(chi + 1e-9);
        }
    });

    it("is deterministic", () => {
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
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
