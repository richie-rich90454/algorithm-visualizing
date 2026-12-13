/** radau-iiia-collocation.test.ts - Exponential oracle, fifth-order convergence, L-stability, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { radauStep } from "./radau-iiia-collocation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length);
}

describe("Radau IIA collocation", () => {
    it("matches the closed-form exponential to high accuracy", () => {
        for (const lambda of [1, -1, 0.5]) {
            const step = radauStep(lambda, 1, 0.01);
            expect(step.error).toBeLessThan(1e-12);
            expect(step.residual).toBeLessThan(1e-9);
        }
    });

    it("converges at fifth order", () => {
        const coarse = radauStep(1, 1, 0.1).error;
        const fine = radauStep(1, 1, 0.05).error;
        expect(fine).toBeLessThan(coarse);
        expect(coarse / Math.max(fine, 1e-18)).toBeGreaterThan(20);
    });

    it("is L-stable on a stiff decaying mode", () => {
        const step = radauStep(-1000, 1, 1);
        expect(Math.abs(step.next)).toBeLessThan(1e-2);
    });

    it("is deterministic and emits well-formed frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]!.meta["done"]).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
