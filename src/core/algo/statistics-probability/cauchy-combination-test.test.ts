/**
 * cauchy-combination-test.test.ts - Independent formula, exact invariants,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cauchy-combination-test";
import type { VisualFrame } from "@/types";

interface Input {
    pValues: number[];
    weights: number[];
    alpha: number;
}

function checkFrames(frames: VisualFrame[], m: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(m + 1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

/** Direct formula from the definition, independent of the module's loop. */
function reference(pValues: number[], weights: number[]): number {
    const sum = weights.reduce((total, value) => total + value, 0);
    let t = 0;
    for (let i = 0; i < pValues.length; i += 1) {
        t += (weights[i] / sum) * Math.tan((0.5 - pValues[i]) * Math.PI);
    }
    return Math.min(1, Math.max(0, 0.5 - Math.atan(t) / Math.PI));
}

function finalMeta(frames: VisualFrame[]) {
    return frames[frames.length - 1]?.meta;
}

describe("Cauchy Combination Test", () => {
    it("matches the direct formula on the default input", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.pValues.length);
        const meta = finalMeta(frames);
        expect(Number(meta?.["combined"])).toBeCloseTo(reference(input.pValues, input.weights), 12);
        expect(Number(meta?.["total"])).toBeCloseTo(
            input.pValues.reduce((sum, p) => sum + 0.25 * Math.tan((0.5 - p) * Math.PI), 0),
            12,
        );
        expect(meta?.["reject"]).toBe(true);
    });

    it("returns the input p-value when there is only one", () => {
        for (const p of [0.001, 0.05, 0.3, 0.9]) {
            const frames = [...mod.run({ pValues: [p] })];
            checkFrames(frames, 1);
            expect(Number(finalMeta(frames)?.["combined"])).toBeCloseTo(p, 10);
        }
    });

    it("returns p0 when every p-value equals p0", () => {
        const frames = [...mod.run({ pValues: [0.2, 0.2, 0.2, 0.2, 0.2], weights: [1, 2, 3, 4, 5] })];
        checkFrames(frames, 5);
        expect(Number(finalMeta(frames)?.["combined"])).toBeCloseTo(0.2, 10);
    });

    it("is invariant to weight scaling and monotone in each p-value", () => {
        const base = [0.02, 0.1, 0.4];
        const a = [...mod.run({ pValues: base, weights: [1, 2, 3] })];
        const b = [...mod.run({ pValues: base, weights: [10, 20, 30] })];
        expect(Number(finalMeta(a)?.["combined"])).toBeCloseTo(Number(finalMeta(b)?.["combined"]), 12);
        const lower = [...mod.run({ pValues: [0.02, 0.1, 0.2], weights: [1, 2, 3] })];
        expect(Number(finalMeta(lower)?.["combined"])).toBeLessThan(Number(finalMeta(a)?.["combined"]));
        for (const frames of [a, b, lower]) {
            const value = Number(finalMeta(frames)?.["combined"]);
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
        }
    });

    it("produces identical frames on repeated runs", () => {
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
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
