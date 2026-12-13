/**
 * counterfactual-explanation.test.ts - Independent gradient-descent oracle,
 * proximity improvement, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./counterfactual-explanation";
import type { VisualFrame } from "@/types";

interface Input {
    point: number[];
    weights: number[];
    bias: number;
    target: number;
    lambda: number;
    lr: number;
    iterations: number;
}

/** Independent reimplementation of the counterfactual descent. */
function reference(input: Input): number[][] {
    const [x0, x1] = input.point;
    const [w0, w1] = input.weights;
    const z = [x0 ?? 0, x1 ?? 0];
    const path: number[][] = [];
    for (let t = 0; t < input.iterations; t += 1) {
        const s = (w0 ?? 0) * (z[0] ?? 0) + (w1 ?? 0) * (z[1] ?? 0) + input.bias;
        const g0 = 2 * input.lambda * (s - input.target) * (w0 ?? 0) + 2 * ((z[0] ?? 0) - (x0 ?? 0));
        const g1 = 2 * input.lambda * (s - input.target) * (w1 ?? 0) + 2 * ((z[1] ?? 0) - (x1 ?? 0));
        z[0] = (z[0] ?? 0) - input.lr * g0;
        z[1] = (z[1] ?? 0) - input.lr * g1;
        path.push(z.slice());
    }
    return path;
}

function checkFrames(frames: VisualFrame[], iterations: number): void {
    expect(frames.length).toBe(3 * iterations + 2);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? 0);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("Counterfactual Explanation", () => {
    it("matches an independent descent path", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.iterations);
        const expected = reference(input);
        for (let t = 0; t < expected.length; t += 1) {
            const move = frames[3 + t * 3];
            expect(Number(move?.meta["z0"])).toBeCloseTo(expected[t]?.[0] ?? 0, 10);
            expect(Number(move?.meta["z1"])).toBeCloseTo(expected[t]?.[1] ?? 0, 10);
        }
    });

    it("moves the prediction closer to the target", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const first = frames[0];
        const last = frames[frames.length - 1];
        const initialGap = Math.abs(Number(first?.meta["score"]) - input.target);
        const finalGap = Math.abs(Number(last?.meta["score"]) - input.target);
        expect(finalGap).toBeLessThan(initialGap);
        expect(Number(last?.meta["distance"])).toBeGreaterThan(0);
    });

    it("keeps the path nodes and edges consistent", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        frames.forEach((frame) => {
            const pathLength = frame.entities.filter((e) => e.metadata["role"] === "candidate").length;
            expect(pathLength).toBeLessThanOrEqual(input.iterations);
            expect(frame.edges.length).toBe(pathLength);
        });
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => `${frame.meta["z0"]},${frame.meta["z1"]}`);
        const b = [...mod.run(mod.defaultInput)].map((frame) => `${frame.meta["z0"]},${frame.meta["z1"]}`);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
