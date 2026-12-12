/**
 * oja-rule.test.ts - Power-iteration oracle, unit norm, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./oja-rule";
import type { VisualFrame } from "@/types";

interface Input {
    samples: number[][];
    start: number[];
    lr: number;
    epochs: number;
}

/** Top eigenvector of the sample covariance by plain power iteration. */
function topEigenvector(samples: number[][]): number[] {
    let c00 = 0;
    let c01 = 0;
    let c11 = 0;
    for (const x of samples) {
        c00 += (x[0] ?? 0) ** 2;
        c01 += (x[0] ?? 0) * (x[1] ?? 0);
        c11 += (x[1] ?? 0) ** 2;
    }
    let v = [1, 0];
    for (let i = 0; i < 500; i += 1) {
        const next = [c00 * (v[0] ?? 0) + c01 * (v[1] ?? 0), c01 * (v[0] ?? 0) + c11 * (v[1] ?? 0)];
        const n = Math.hypot(next[0] ?? 0, next[1] ?? 0);
        v = n > 0 ? [(next[0] ?? 0) / n, (next[1] ?? 0) / n] : v;
    }
    return v;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(frame.entities.length - 1);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(typeof frame.meta["norm"]).toBe("number");
    });
}

describe("Oja's Rule", () => {
    it("converges to the dominant eigenvector", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const expected = topEigenvector(input.samples);
        const dot = (Number(final?.["w0"]) * expected[0]! + Number(final?.["w1"]) * expected[1]!);
        expect(Math.abs(dot)).toBeGreaterThan(0.99);
    });

    it("keeps the weight at unit length after every epoch", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (frame.codeLineNumber === 4 || frame.codeLineNumber === 5) {
                expect(Number(frame.meta["norm"])).toBeCloseTo(1, 9);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta["rayleigh"]);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta["rayleigh"]);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
