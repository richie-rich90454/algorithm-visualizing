/** lsqr.test.ts - Independent normal-equation oracle, residual behavior, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, { lsqr } from "./lsqr";
import type { VisualFrame } from "@/types";

/** Independent normal-equation solve by Gaussian elimination. */
function normalEquations(a: number[][], b: number[]): number[] {
    const n = a[0]?.length ?? 0;
    const m: number[][] = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
    for (let i = 0; i < a.length; i += 1) {
        for (let r = 0; r < n; r += 1) {
            for (let c = 0; c < n; c += 1)
                m[r]![c] = (m[r]![c] ?? 0) + (a[i]![r] ?? 0) * (a[i]![c] ?? 0);
            m[r]![n] = (m[r]![n] ?? 0) + (a[i]![r] ?? 0) * (b[i] ?? 0);
        }
    }
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(m[row]![col] ?? 0) > Math.abs(m[pivot]![col] ?? 0)) pivot = row;
        }
        [m[col], m[pivot]] = [m[pivot]!, m[col]!];
        const scale = m[col]![col] || 1;
        for (let c = col; c <= n; c += 1) m[col]![c] = (m[col]![c] ?? 0) / scale;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = m[row]![col] ?? 0;
            for (let c = col; c <= n; c += 1)
                m[row]![c] = (m[row]![c] ?? 0) - factor * (m[col]![c] ?? 0);
        }
    }
    return Array.from({ length: n }, (_, i) => m[i]![n] ?? 0);
}

function residual(a: number[][], b: number[], x: number[]): number {
    return Math.sqrt(
        a.reduce((total, row, i) => {
            const fitted = row.reduce((sum, value, j) => sum + value * (x[j] ?? 0), 0);
            return total + (fitted - (b[i] ?? 0)) ** 2;
        }, 0),
    );
}

function checkFrames(frames: VisualFrame[], columns: number, pseudocodeLength: number): void {
    expect(frames.length).toBeGreaterThan(4);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(columns);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudocodeLength);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(
        Array.from({ length: pseudocodeLength }, (_, i) => i),
    );
}

describe("LSQR", () => {
    it("matches the normal-equation solution", () => {
        const cases: Array<{ a: number[][]; b: number[] }> = [
            {
                a: [
                    [1, 1],
                    [1, 2],
                    [1, 3],
                    [1, 4],
                ],
                b: [2, 3, 5, 4],
            },
            {
                a: [
                    [1, 1],
                    [1, -1],
                ],
                b: [3, 1],
            },
            {
                a: [
                    [2, 0],
                    [0, 3],
                    [1, 1],
                ],
                b: [4, 9, 5],
            },
            {
                a: [
                    [1, 2, 0],
                    [0, 1, 1],
                    [1, 0, 2],
                    [2, 1, 1],
                ],
                b: [1, 2, 3, 4],
            },
        ];
        for (const testCase of cases) {
            const expected = normalEquations(testCase.a, testCase.b);
            const result = lsqr(testCase.a, testCase.b, 12, 1e-12);
            result.x.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 6));
            expect(result.trueResidual).toBeCloseTo(residual(testCase.a, testCase.b, expected), 6);
        }
    });

    it("drives the residual estimate down", () => {
        const a = [
            [1, 1],
            [1, 2],
            [1, 3],
            [1, 4],
        ];
        const b = [2, 3, 5, 4];
        const result = lsqr(a, b, 6, 1e-12);
        expect(result.iterations.length).toBeGreaterThan(1);
        const first = result.iterations[0]!.residualEstimate;
        const last = result.iterations[result.iterations.length - 1]!.residualEstimate;
        expect(last).toBeLessThan(first);
        expect(result.residualEstimate).toBeCloseTo(result.trueResidual, 3);
        for (const entry of result.iterations) {
            expect(entry.alpha).toBeGreaterThanOrEqual(0);
            expect(entry.beta).toBeGreaterThanOrEqual(0);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as { matrix: number[][] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.matrix[0]?.length ?? 0, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["done"]).toBe(true);
        expect(Number(final?.["trueResidual"])).toBeLessThan(Math.sqrt(54));
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
