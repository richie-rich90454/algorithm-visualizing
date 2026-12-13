/**
 * buffons-needle.test.ts - Crossing oracle, pi convergence, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./buffons-needle";
import type { VisualFrame } from "@/types";

interface Input {
    needles: number;
    length: number;
    spacing: number;
    seed: number;
}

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

describe("Buffon's Needle", () => {
    it("recomputes every crossing test from the recorded distance and angle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        let hits = 0;
        for (const frame of frames) {
            if (frame.codeLineNumber !== 1) continue;
            const centerY = Number(frame.meta["centerY"]);
            const theta = Number(frame.meta["theta"]);
            const threshold = Number(frame.meta["threshold"]);
            expect(threshold).toBeCloseTo((input.length / 2) * Math.sin(theta), 12);
            const expected = centerY <= threshold;
            expect(frame.meta["hit"]).toBe(expected);
            if (expected) hits += 1;
        }
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["crossings"])).toBe(hits);
    });

    it("estimates pi within Monte Carlo error on a long run", () => {
        const frames = [...mod.run({ needles: 3000, length: 1, spacing: 1, seed: 2026 })];
        const final = frames[frames.length - 1]?.meta;
        const estimate = Number(final?.["piEstimate"]);
        const crossings = Number(final?.["crossings"]);
        expect(estimate).toBeCloseTo((2 * 3000) / crossings, 12);
        expect(Math.abs(estimate - Math.PI)).toBeLessThan(0.15);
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
