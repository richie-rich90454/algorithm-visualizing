/**
 * ratio-of-uniforms.test.ts - Acceptance oracle, moments, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./ratio-of-uniforms";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
    });
}

describe("Ratio of Uniforms Sampling", () => {
    it("accepts exactly when u squared is at most the density", () => {
        const frames = [...mod.run({ proposals: 300, seed: 5 })];
        checkFrames(frames);
        const samples: number[] = [];
        for (const frame of frames) {
            if (frame.codeLineNumber !== 2 && frame.codeLineNumber !== 3) continue;
            const u = frame.meta["u"];
            const v = frame.meta["v"];
            if (typeof u !== "number" || typeof v !== "number") continue;
            const expectedHit = u * u <= Math.exp(-(v / u));
            const x = frame.meta["x"];
            if (expectedHit) {
                expect(typeof x).toBe("number");
                expect(x as number).toBeCloseTo(v / u, 12);
                samples.push(x as number);
            } else {
                expect(x).toBeUndefined();
            }
        }
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["accepted"])).toBe(samples.length);
    });

    it("matches the mean and variance of the unit exponential", () => {
        const frames = [...mod.run({ proposals: 3000, seed: 2024 })];
        const samples: number[] = [];
        for (const frame of frames) {
            const x = frame.meta["x"];
            if (typeof x === "number") samples.push(x);
        }
        const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
        const variance = samples.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (samples.length - 1);
        expect(Math.abs(mean - 1)).toBeLessThan(0.15);
        expect(Math.abs(variance - 1)).toBeLessThan(0.3);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["mean"])).toBeCloseTo(mean, 10);
        expect(Number(final?.["variance"])).toBeCloseTo(variance, 10);
    });

    it("references every pseudocode line and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        const used = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
