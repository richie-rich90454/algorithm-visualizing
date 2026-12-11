/**
 * gini-coefficient.test.ts - Pairwise-difference oracle, known cases, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./gini-coefficient";
import type { VisualFrame } from "@/types";

/** Brute-force Gini from all pairwise absolute differences. */
function pairwiseGini(values: number[]): number {
    const n = values.length;
    if (n === 0) {
        return 0;
    }
    const mean = values.reduce((a, b) => a + b, 0) / n;
    if (mean === 0) {
        return 0;
    }
    let sum = 0;
    for (const a of values) {
        for (const b of values) {
            sum += Math.abs(a - b);
        }
    }
    return sum / (2 * n * n * mean);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Gini coefficient", () => {
    it("matches the pairwise-difference definition", () => {
        const cases = [
            [2, 4, 4, 6, 8, 10],
            [1, 1, 1, 1],
            [0, 0, 0, 0, 7],
            [0.5, 2.5, 3, 9, 12],
            [5],
        ];
        for (const values of cases) {
            const frames = [...mod.run({ values })];
            checkFrames(frames, values.length);
            const gini = Number(frames[frames.length - 1]!.meta["gini"]);
            expect(gini).toBeCloseTo(pairwiseGini(values), 8);
        }
    });

    it("returns zero for perfect equality and the maximum for one holder", () => {
        const equal = [...mod.run({ values: [3, 3, 3, 3] })];
        expect(Number(equal[equal.length - 1]!.meta["gini"])).toBeCloseTo(0, 10);

        const concentrated = [...mod.run({ values: [0, 0, 0, 10] })];
        expect(Number(concentrated[concentrated.length - 1]!.meta["gini"])).toBeCloseTo(0.75, 10);
    });

    it("is scale invariant", () => {
        const base = [...mod.run({ values: [1, 2, 3, 4, 5] })];
        const scaled = [...mod.run({ values: [10, 20, 30, 40, 50] })];
        expect(Number(scaled[scaled.length - 1]!.meta["gini"])).toBeCloseTo(
            Number(base[base.length - 1]!.meta["gini"]),
            10,
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
