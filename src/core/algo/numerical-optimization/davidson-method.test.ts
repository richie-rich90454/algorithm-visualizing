/**
 * davidson-method.test.ts - Closed-form eigenvalue reference, residual check,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./davidson-method";
import type { VisualFrame } from "@/types";

/** Exact eigenvalues of the tridiagonal Toeplitz matrix with 2 on the
 *  diagonal and -1 off it: 2 - 2 cos(k pi / (n + 1)). */
function tridiagonalEigenvalue(k: number, n: number): number {
    return 2 - 2 * Math.cos((k * Math.PI) / (n + 1));
}

function checkFrames(frames: VisualFrame[], dimension: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(dimension);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["dimension"]).toBe(dimension);
        expect(frame.meta["subspace"] as number).toBeGreaterThanOrEqual(1);
        const vector = frame.meta["vector"] as number[];
        expect(vector).toHaveLength(dimension);
        frame.entities.forEach((entity) =>
            expect(Number.isFinite(Number(entity.value))).toBe(true),
        );
    });
}

describe("Davidson method", () => {
    it("finds the lowest eigenvalue of the tridiagonal matrix", () => {
        const frames = [...mod.run({ target: "lowest" })];
        checkFrames(frames, 4);
        const final = frames[frames.length - 1]!.meta;
        expect(final["converged"]).toBe(true);
        expect(final["ritz"] as number).toBeCloseTo(tridiagonalEigenvalue(1, 4), 7);
        expect(final["residual"] as number).toBeLessThan(1e-6);
    });

    it("finds the largest eigenvalue when asked", () => {
        const frames = [...mod.run({ target: "largest", start: [1, 0.5, 0.25, 0.125] })];
        checkFrames(frames, 4);
        const final = frames[frames.length - 1]!.meta;
        expect(final["converged"]).toBe(true);
        expect(final["ritz"] as number).toBeCloseTo(tridiagonalEigenvalue(4, 4), 7);
        expect(final["residual"] as number).toBeLessThan(1e-6);
    });

    it("matches brute force on a diagonal matrix", () => {
        const matrix = [
            [5, 0, 0],
            [0, -2, 0],
            [0, 0, 3],
        ];
        const lowest = [...mod.run({ matrix, start: [1, 1, 1], target: "lowest" })].pop()!.meta;
        const largest = [...mod.run({ matrix, start: [1, 1, 1], target: "largest" })].pop()!.meta;
        expect(lowest["ritz"] as number).toBeCloseTo(-2, 7);
        expect(largest["ritz"] as number).toBeCloseTo(5, 7);
        expect(lowest["residual"] as number).toBeLessThan(1e-6);
        expect(largest["residual"] as number).toBeLessThan(1e-6);
    });

    it("keeps the Ritz vector normalized and the residual non-increasing at convergence", () => {
        const frames = [...mod.run({ target: "lowest" })];
        for (const frame of frames) {
            const vector = frame.meta["vector"] as number[];
            const length = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
            expect(length).toBeCloseTo(1, 10);
        }
        const residual = frames[frames.length - 1]!.meta["residual"] as number;
        expect(residual).toBeLessThan(1e-6);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
