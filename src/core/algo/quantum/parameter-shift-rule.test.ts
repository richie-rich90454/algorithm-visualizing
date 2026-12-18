/** parameter-shift-rule.test.ts - Exact gradient, finite difference, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./parameter-shift-rule";
import type { VisualFrame } from "@/types";

const SHIFT = Math.PI / 2;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Parameter-Shift Rule", () => {
    it("matches the exact derivative for many angles", () => {
        for (let k = 0; k < 24; k += 1) {
            const theta = -Math.PI + (k / 24) * 2 * Math.PI;
            const frames = [...mod.run({ theta })];
            checkFrames(frames);
            const final = frames.at(-1)!;
            expect(final.meta["plus"] as number).toBeCloseTo(Math.cos(theta + SHIFT), 12);
            expect(final.meta["minus"] as number).toBeCloseTo(Math.cos(theta - SHIFT), 12);
            expect(final.meta["gradient"] as number).toBeCloseTo(-Math.sin(theta), 12);
            const check = frames.find((f) => f.meta["analytic"] !== undefined)!;
            expect(check.meta["error"] as number).toBeLessThan(1e-9);
        }
    });

    it("agrees with a finite difference", () => {
        const final = [...mod.run({ theta: 0.7 })].at(-1)!;
        const check = [...mod.run({ theta: 0.7 })].find((f) => f.meta["analytic"] !== undefined)!;
        expect(check.meta["finiteDifference"] as number).toBeCloseTo(
            check.meta["analytic"] as number,
            5,
        );
        expect(final.meta["theta"]).toBe(0.7);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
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
