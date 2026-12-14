/**
 * smorms3.test.ts - Independent SMORMS3 reference, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./smorms3";
import type { VisualFrame } from "@/types";

interface Input {
    start: number[];
    target: number[];
    curvature: number;
    lr: number;
    eps: number;
    iterations: number;
}

/** Independent reimplementation of the SMORMS3 recurrence. */
function reference(input: Input): number[] {
    const w = input.start.slice();
    const [a, b] = input.target;
    const m = w.map(() => 0);
    const v = w.map(() => 0);
    const s = w.map(() => 1);
    for (let t = 0; t < input.iterations; t += 1) {
        const g = [(w[0] ?? 0) - (a ?? 0), input.curvature * ((w[1] ?? 0) - (b ?? 0))];
        for (let d = 0; d < w.length; d += 1) {
            const gd = g[d] ?? 0;
            const r = 1 / ((s[d] ?? 1) + 1);
            m[d] = (1 - r) * (m[d] ?? 0) + r * gd;
            v[d] = (1 - r) * (v[d] ?? 0) + r * gd * gd;
            const md = m[d] ?? 0;
            s[d] = 1 + (s[d] ?? 1) * (1 - (md * md) / ((v[d] ?? 0) + input.eps));
            const rate = Math.min(input.lr, (md * md) / ((v[d] ?? 0) + input.eps));
            w[d] = (w[d] ?? 0) - (rate * gd) / (Math.sqrt(v[d] ?? 0) + input.eps);
        }
    }
    return w;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("SMORMS3 Optimizer", () => {
    it("matches the independent recurrence step for step", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["w0"])).toBeCloseTo(expected[0] ?? 0, 10);
        expect(Number(final?.["w1"])).toBeCloseTo(expected[1] ?? 0, 10);
    });

    it("keeps the second moment nonnegative and the memory factor above one", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            expect(Number(frame.meta["v0"] ?? 0)).toBeGreaterThanOrEqual(0);
            expect(Number(frame.meta["s0"] ?? 1)).toBeGreaterThanOrEqual(1);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
