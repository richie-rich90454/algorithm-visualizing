/**
 * conjugate-residual.test.ts - Direct-solve oracle, monotone residual, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { conjugateResidual, matVec, norm } from "./conjugate-residual";
import type { VisualFrame } from "@/types";

const INPUT = mod.defaultInput as {
    matrix: number[][];
    rhs: number[];
    initial: number[];
    tolerance: number;
    maxIterations: number;
};

/** Independent dense solve by Gaussian elimination with partial pivoting. */
function directSolve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col] ?? 0) > Math.abs(a[pivot]![col] ?? 0)) pivot = row;
        }
        const swap = a[col]!;
        a[col] = a[pivot]!;
        a[pivot] = swap;
        const diagonal = a[col]![col] ?? 1;
        for (let k = col; k <= n; k += 1) a[col]![k] = (a[col]![k] ?? 0) / diagonal;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = a[row]![col] ?? 0;
            for (let k = col; k <= n; k += 1)
                a[row]![k] = (a[row]![k] ?? 0) - factor * (a[col]![k] ?? 0);
        }
    }
    return a.map((row) => row[n] ?? 0);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.entities.length).toBe(Number(frame.meta["iterations"]));
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Conjugate residual", () => {
    it("matches a direct solve on several symmetric systems", () => {
        const systems = [
            { matrix: INPUT.matrix, rhs: INPUT.rhs },
            {
                matrix: [
                    [2, -1],
                    [-1, 2],
                ],
                rhs: [1, 0],
            },
            {
                matrix: [
                    [10, 2, 1],
                    [2, 8, -2],
                    [1, -2, 6],
                ],
                rhs: [7, -3, 4],
            },
        ];
        for (const system of systems) {
            const result = conjugateResidual(system.matrix, system.rhs, undefined, 1e-12, 30);
            const expected = directSolve(system.matrix, system.rhs);
            expect(result.converged).toBe(true);
            result.solution.forEach((value, index) =>
                expect(value).toBeCloseTo(expected[index]!, 7),
            );
        }
    });

    it("reduces the residual at every step and meets the tolerance", () => {
        const result = conjugateResidual(
            INPUT.matrix,
            INPUT.rhs,
            INPUT.initial,
            INPUT.tolerance,
            INPUT.maxIterations,
        );
        for (let i = 1; i < result.history.length; i += 1) {
            expect(result.history[i]!.residualNorm).toBeLessThanOrEqual(
                result.history[i - 1]!.residualNorm + 1e-12,
            );
        }
        expect(result.converged).toBe(true);
        const residual = INPUT.rhs.map(
            (value, index) => value - matVec(INPUT.matrix, result.solution)[index]!,
        );
        expect(norm(residual)).toBeLessThanOrEqual(INPUT.tolerance);
        expect(result.iterations).toBeLessThanOrEqual(INPUT.matrix.length);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = [...mod.run(INPUT)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(final.meta["converged"]).toBe(true);
        expect(final.meta["solution"]).toEqual(expect.any(Array));
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...referenced].sort()).toEqual((mod.pseudocode ?? []).map((_, index) => index));
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify(frames));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
