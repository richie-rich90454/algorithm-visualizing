/** complex-step-differentiation.test.ts - Exact-derivative oracle, cancellation contrast, frames. */

import { describe, expect, it } from "vitest";
import mod from "./complex-step-differentiation";
import type { VisualFrame } from "@/types";

const EXACT: Record<string, (x: number) => number> = {
    sin: Math.cos,
    exp: Math.exp,
    cube: (x) => 3 * x * x,
    cosh: Math.sinh,
};

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBe(rows + 2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * 5);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(5);
    });
}

describe("Complex-Step Differentiation", () => {
    it("is accurate where the forward difference has already lost precision", () => {
        for (const fn of ["sin", "exp", "cube", "cosh"]) {
            const frames = [...mod.run({ fn, x: 0.7 })];
            checkFrames(frames, 8);
            const exact = EXACT[fn]!(0.7);
            for (const frame of frames.slice(1, -1)) {
                const h = Number(frame.meta["h"]);
                const complexError = Math.abs(Number(frame.meta["complex"]) - exact);
                if (h <= 1e-8) {
                    expect(complexError).toBeLessThan(1e-9);
                }
            }
            const final = frames[frames.length - 1]!.meta;
            expect(Number(final["bestComplexError"])).toBeLessThan(1e-9);
            expect(Number(final["worstForwardError"])).toBeGreaterThan(1e-3);
        }
    });

    it("matches the exact derivative to second order for moderate h", () => {
        const frames = [...mod.run({ fn: "exp", x: 0.5 })];
        const exact = Math.exp(0.5);
        const h = 1e-2;
        const row = frames.find((frame) => frame.meta["h"] === h)!;
        const error = Math.abs(Number(row.meta["complex"]) - exact);
        expect(error).toBeLessThan(h * h);
        expect(error).toBeGreaterThan(0);
    });

    it("keeps the complex error bounded as h shrinks", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const errors = (frames[frames.length - 1]!.meta["complexErrors"] as number[]).slice();
        expect(errors.length).toBe(8);
        // The coarse step has O(h^2) truncation error; every smaller step stays near machine precision.
        expect(Math.max(...errors.slice(1))).toBeLessThan(1e-9);
        const forward = frames[frames.length - 1]!.meta["forwardErrors"] as number[];
        expect(forward[forward.length - 1]!).toBeGreaterThan(errors[errors.length - 1]!);
    });

    it("produces identical frames for the same input", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(10);
        expect(generator.next().done).toBe(true);
    });
});
