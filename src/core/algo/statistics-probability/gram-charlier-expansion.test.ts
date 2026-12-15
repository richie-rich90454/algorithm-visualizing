/**
 * gram-charlier-expansion.test.ts - Independent Hermite oracle, limits, shape.
 */

import { describe, expect, it } from "vitest";
import mod, { gramCharlier } from "./gram-charlier-expansion";
import type { VisualFrame } from "@/types";

function normalPdf(x: number): number {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(29);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

describe("Gram-Charlier Expansion", () => {
    it("reduces to the normal density when the moments vanish", () => {
        for (const x of [-1.5, -0.2, 0, 0.7, 2.1]) {
            expect(gramCharlier(x, 0, 0)).toBeCloseTo(normalPdf(x), 14);
        }
    });

    it("matches a hand-computed Hermite combination", () => {
        const x = 0.5;
        const skew = 0.8;
        const excess = 1.2;
        const h3 = x ** 3 - 3 * x;
        const h4 = x ** 4 - 6 * x ** 2 + 3;
        const h6 = x ** 6 - 15 * x ** 4 + 45 * x ** 2 - 15;
        const expected =
            normalPdf(x) * (1 + (skew / 6) * h3 + (excess / 24) * h4 + ((skew * skew) / 72) * h6);
        expect(gramCharlier(x, skew, excess)).toBeCloseTo(expected, 14);
    });

    it("keeps the integrated absolute error small for a mild shape", () => {
        const frames = [...mod.run({ shape: 4, points: 29 })];
        checkFrames(frames);
        const l1 = Number(frames[frames.length - 1]?.meta["l1Error"]);
        expect(l1).toBeGreaterThan(0);
        expect(l1).toBeLessThan(0.15);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.meta["expansion"])).toEqual(
            b.map((frame) => frame.meta["expansion"]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
