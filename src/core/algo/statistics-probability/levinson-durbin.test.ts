/**
 * levinson-durbin.test.ts - Independent Toeplitz solve, Yule-Walker residual,
 * reflection stability, frame shape, coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { levinsonDurbin } from "./levinson-durbin";
import type { VisualFrame } from "@/types";

/** Solve R phi = r by Gaussian elimination with partial pivoting. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const rows = matrix.map((row, i) => [...row, rhs[i]!]);
    for (let c = 0; c < n; c += 1) {
        let pivot = c;
        for (let r = c + 1; r < n; r += 1) if (Math.abs(rows[r]![c]!) > Math.abs(rows[pivot]![c]!)) pivot = r;
        [rows[c], rows[pivot]] = [rows[pivot]!, rows[c]!];
        const value = rows[c]![c]!;
        for (let j = c; j <= n; j += 1) rows[c]![j]! /= value;
        for (let r = 0; r < n; r += 1) {
            if (r === c) continue;
            const factor = rows[r]![c]!;
            for (let j = c; j <= n; j += 1) rows[r]![j]! -= factor * rows[c]![j]!;
        }
    }
    return rows.map((row) => row[n]!);
}

function checkFrames(frames: VisualFrame[], p: number): void {
    expect(frames.length).toBe(2 + 5 * p + 1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(p + 1);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const seen = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(seen.has(line)).toBe(true);
}

describe("Levinson-Durbin Recursion", () => {
    it("solves the Yule-Walker system that a general linear solver solves", () => {
        for (const r of [[4, 2, 1, 0.5], [1, 0.5], [2, -0.4, 0.12, -0.03]]) {
            const result = levinsonDurbin(r);
            const p = r.length - 1;
            const matrix = Array.from({ length: p }, (_, i) =>
                Array.from({ length: p }, (_, j) => r[Math.abs(i - j)]!),
            );
            const phi = solve(matrix, r.slice(1));
            for (let j = 0; j < p; j += 1) expect(result.coefficients[j + 1]).toBeCloseTo(phi[j]!, 10);
            const residual = r[0]! - phi.reduce((sum, value, j) => sum + value * r[j + 1]!, 0);
            expect(result.errors.at(-1)).toBeCloseTo(residual, 10);
            const product = r[0]! * result.reflections.reduce((acc, k) => acc * (1 - k * k), 1);
            expect(result.errors.at(-1)).toBeCloseTo(product, 10);
            expect(result.reflections.every((k) => Math.abs(k) < 1)).toBe(true);
        }
    });

    it("emits deterministic frames covering every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 3);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify(frames));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(18);
        expect(generator.next().done).toBe(true);
    });
});
