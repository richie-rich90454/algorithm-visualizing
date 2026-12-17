/**
 * lobpcg.test.ts - Closed-form eigenvalue oracle, eigenpair residual,
 * normalization, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lobpcg";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length).toBe(n + 2);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const x = frame.meta["x"] as number[];
        expect(Math.abs(Math.hypot(...x) - 1)).toBeLessThan(1e-9);
    });
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return frames[frames.length - 1]?.meta as Record<string, unknown>;
}

describe("LOBPCG", () => {
    it("finds the smallest eigenvalue of a tridiagonal matrix", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 3);
        const expected = 2 - 2 * Math.cos(Math.PI / 4);
        const meta = finalMeta(frames);
        expect(meta["rho"] as number).toBeCloseTo(expected, 6);
        expect(meta["residual"] as number).toBeLessThan(1e-6);
    });

    it("finds the smallest eigenvalue of a 2x2 matrix", () => {
        const frames = [
            ...mod.run({
                matrix: [
                    [3, 1],
                    [1, 3],
                ],
                start: [1, 0],
                iterations: 20,
                tolerance: 1e-10,
            }),
        ];
        checkFrames(frames, 2);
        const meta = finalMeta(frames);
        expect(meta["rho"] as number).toBeCloseTo(2, 6);
        expect(meta["residual"] as number).toBeLessThan(1e-6);
    });

    it("returns a vector that satisfies the eigen-equation", () => {
        const matrix = [
            [2, 1, 0],
            [1, 2, 1],
            [0, 1, 2],
        ];
        const frames = [...mod.run({ matrix, start: [1, 1, 1], iterations: 30, tolerance: 1e-10 })];
        const meta = finalMeta(frames);
        const x = meta["x"] as number[];
        const rho = meta["rho"] as number;
        const ax = matrix.map((row) => row.reduce((sum, value, j) => sum + value * (x[j] ?? 0), 0));
        for (let i = 0; i < 3; i += 1) {
            expect(ax[i] ?? Number.NaN).toBeCloseTo(rho * (x[i] ?? 0), 5);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
