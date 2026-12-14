/**
 * ehrenfest-urn.test.ts - Independent binomial stationary law, normalization,
 * convergence, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ehrenfest-urn";
import type { VisualFrame } from "@/types";

interface Input {
    balls: number;
    start: number;
    tolerance: number;
    maxSteps: number;
}

/** Independent binomial stationary law built from Pascal's triangle. */
function stationary(balls: number): number[] {
    let row = [1];
    for (let n = 1; n <= balls; n += 1) {
        const next = [1];
        for (let k = 1; k < n; k += 1) next.push((row[k - 1] ?? 0) + (row[k] ?? 0));
        next.push(1);
        row = next;
    }
    const total = 2 ** balls;
    return row.map((value) => value / total);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Ehrenfest Urn", () => {
    it("converges to the independent binomial stationary law", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const distribution = final?.["distribution"] as number[];
        const expected = stationary(input.balls);
        const tv =
            0.5 *
            distribution.reduce((acc, value, k) => acc + Math.abs(value - (expected[k] ?? 0)), 0);
        expect(tv).toBeLessThan(input.tolerance);
        expect(Number(final?.["tv"])).toBeCloseTo(tv, 9);
    });

    it("keeps every distribution normalized and the expected count bounded", () => {
        const input = mod.defaultInput as Input;
        for (const frame of mod.run(input)) {
            const distribution = frame.meta["distribution"] as number[] | undefined;
            if (!distribution) continue;
            expect(distribution.reduce((acc, value) => acc + value, 0)).toBeCloseTo(1, 9);
            expect(distribution.every((value) => value >= 0)).toBe(true);
            const mean = distribution.reduce((acc, value, k) => acc + k * value, 0);
            expect(mean).toBeGreaterThanOrEqual(0);
            expect(mean).toBeLessThanOrEqual(input.balls);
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
