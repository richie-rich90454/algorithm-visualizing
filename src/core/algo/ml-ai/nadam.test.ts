/** nadam.test.ts - Independent update check, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./nadam";
import type { VisualFrame } from "@/types";

interface Input {
    parameters: number[];
    gradients: number[][];
    learningRate: number;
    beta1: number;
    beta2: number;
    epsilon: number;
}

function reference(input: Input): number[] {
    const theta = input.parameters.slice();
    const m = theta.map(() => 0);
    const v = theta.map(() => 0);
    for (let t = 0; t < input.gradients.length; t += 1) {
        const g = input.gradients[t];
        const timeStep = t + 1;
        for (let i = 0; i < theta.length; i += 1) {
            m[i] = input.beta1 * m[i] + (1 - input.beta1) * g[i];
            v[i] = input.beta2 * v[i] + (1 - input.beta2) * g[i] * g[i];
            const mHat = m[i] / (1 - Math.pow(input.beta1, timeStep));
            const vHat = v[i] / (1 - Math.pow(input.beta2, timeStep));
            const nesterov =
                input.beta1 * mHat +
                ((1 - input.beta1) * g[i]) / (1 - Math.pow(input.beta1, timeStep));
            theta[i] -= (input.learningRate * nesterov) / (Math.sqrt(vHat) + input.epsilon);
        }
    }
    return theta;
}

function checkFrames(frames: VisualFrame[], d: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(d);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Nadam Optimizer", () => {
    const input: Input = {
        parameters: [1, -1, 0.5, -0.5],
        gradients: [
            [0.7, -0.6, 0.2, -0.2],
            [0.4, -0.3, 0.1, -0.1],
            [0.2, -0.1, 0.05, -0.05],
        ],
        learningRate: 0.1,
        beta1: 0.9,
        beta2: 0.999,
        epsilon: 1e-8,
    };

    it("matches an independent Nadam replay", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames, input.parameters.length);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta["parameters"] as number[];
        for (let i = 0; i < expected.length; i += 1) {
            expect(final[i]).toBeCloseTo(expected[i], 10);
        }
    });

    it("decreases a positive parameter under a positive gradient", () => {
        const cases: Input = { ...input, parameters: [1], gradients: [[0.5], [0.5]] };
        const frames = [...mod.run(cases)];
        const values = frames.slice(0, -1).map((frame) => Number(frame.entities[0]?.value));
        for (let i = 1; i < values.length; i += 1) {
            expect(values[i]).toBeLessThanOrEqual(values[i - 1]);
        }
        expect(values[values.length - 1]).toBeLessThan(values[0]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(input.gradients.length + 2);
        expect(generator.next().done).toBe(true);
    });
});
