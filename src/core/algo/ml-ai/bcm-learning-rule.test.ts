/**
 * bcm-learning-rule.test.ts - Independent BCM recurrence, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bcm-learning-rule";
import type { VisualFrame } from "@/types";

interface Input {
    inputs: number[][];
    initialWeights: number[];
    initialThreshold: number;
    lr: number;
    tau: number;
}

/** Independent scalar implementation of the BCM recurrence. */
function reference(input: Input): { w: number[]; theta: number; path: number[][] } {
    let w = input.initialWeights.slice();
    let theta = input.initialThreshold;
    const path = [w.slice()];
    for (const x of input.inputs) {
        const y = (w[0] ?? 0) * (x[0] ?? 0) + (w[1] ?? 0) * (x[1] ?? 0);
        theta += (y * y - theta) / input.tau;
        const phi = y * (y - theta);
        w = [(w[0] ?? 0) + input.lr * phi * (x[0] ?? 0), (w[1] ?? 0) + input.lr * phi * (x[1] ?? 0)];
        path.push(w.slice());
    }
    return { w, theta, path };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(Math.max(0, frame.entities.length - 1));
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(typeof frame.meta["theta"]).toBe("number");
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("BCM Learning Rule", () => {
    it("matches an independent recurrence for weights and threshold", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const meta = frames[frames.length - 1]!.meta;
        expect(Number(meta["w0"])).toBeCloseTo(expected.w[0] ?? 0, 10);
        expect(Number(meta["w1"])).toBeCloseTo(expected.w[1] ?? 0, 10);
        expect(Number(meta["theta"])).toBeCloseTo(expected.theta, 10);
    });

    it("keeps the threshold nonnegative and applies the convex update", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        let previous = Number(frames[0]!.meta["theta"]);
        for (const frame of frames) {
            const theta = Number(frame.meta["theta"]);
            expect(theta).toBeGreaterThanOrEqual(0);
            if (frame.codeLineNumber === 3) {
                const y = Number(frame.meta["y"]);
                expect(theta).toBeCloseTo(previous + (y * y - previous) / input.tau, 10);
            }
            previous = theta;
        }
    });

    it("grows one path node per sample", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        expect(frames[frames.length - 1]!.entities.length).toBe(input.inputs.length + 1);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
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
