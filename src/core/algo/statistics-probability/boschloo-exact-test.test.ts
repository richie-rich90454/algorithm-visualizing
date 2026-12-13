/**
 * boschloo-exact-test.test.ts - Independent exact enumeration, grid maximum,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./boschloo-exact-test";
import type { VisualFrame } from "@/types";

interface Input {
    successes1: number;
    trials1: number;
    successes2: number;
    trials2: number;
    gridPoints: number;
}

function combinations(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let result = 1;
    for (let index = 1; index <= k; index += 1) {
        result = (result * (n - k + index)) / index;
    }
    return result;
}

function hypergeometric(x1: number, n1: number, n2: number, column1: number): number {
    const x2 = column1 - x1;
    if (x2 < 0 || x2 > n2) return 0;
    return (combinations(n1, x1) * combinations(n2, x2)) / combinations(n1 + n2, column1);
}

/** Independent two-sided Fisher p-value by direct enumeration. */
function fisher(x1: number, x2: number, n1: number, n2: number): number {
    const column1 = x1 + x2;
    const observed = hypergeometric(x1, n1, n2, column1);
    let total = 0;
    for (let a = Math.max(0, column1 - n2); a <= Math.min(n1, column1); a += 1) {
        const probability = hypergeometric(a, n1, n2, column1);
        if (probability <= observed + 1e-12) total += probability;
    }
    return Math.min(1, total);
}

function binomial(k: number, n: number, p: number): number {
    if (p <= 0) return k === 0 ? 1 : 0;
    if (p >= 1) return k === n ? 1 : 0;
    return combinations(n, k) * p ** k * (1 - p) ** (n - k);
}

function checkFrames(frames: VisualFrame[], gridPoints: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(gridPoints);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect((frame.meta["grid"] as number[]).length).toBe(gridPoints);
    });
}

describe("Boschloo's exact test", () => {
    it("matches an independent exact enumeration", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.gridPoints);
        const observed = fisher(input.successes1, input.successes2, input.trials1, input.trials2);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["observedFisher"])).toBeCloseTo(observed, 12);
        const recorded = final?.["rejectionProbabilities"] as number[];
        const grid = final?.["grid"] as number[];
        let expectedMax = -1;
        grid.forEach((p, index) => {
            let total = 0;
            for (let a = 0; a <= input.trials1; a += 1) {
                for (let b = 0; b <= input.trials2; b += 1) {
                    if (fisher(a, b, input.trials1, input.trials2) <= observed + 1e-12) {
                        total += binomial(a, input.trials1, p) * binomial(b, input.trials2, p);
                    }
                }
            }
            expect(recorded[index]).toBeCloseTo(total, 12);
            expectedMax = Math.max(expectedMax, total);
        });
        expect(Number(final?.["pValue"])).toBeCloseTo(expectedMax, 12);
    });

    it("produces a valid probability", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const pValue = Number(frames[frames.length - 1]?.meta["pValue"]);
        expect(pValue).toBeGreaterThanOrEqual(0);
        expect(pValue).toBeLessThanOrEqual(1);
        for (const frame of frames) {
            for (const probability of frame.meta["rejectionProbabilities"] as number[]) {
                expect(probability).toBeGreaterThanOrEqual(0);
                expect(probability).toBeLessThanOrEqual(1);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
