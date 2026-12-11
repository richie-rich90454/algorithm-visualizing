/** median-polish.test.ts - Reconstruction, median-zero, robustness, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./median-polish";
import type { VisualFrame } from "@/types";

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Median Polish", () => {
    const matrix = [
        [12, 11, 14, 10],
        [8, 7, 9, 6],
        [15, 16, 18, 14],
    ];

    it("reconstructs every cell and leaves median-zero residuals", () => {
        const frames = [...mod.run({ matrix, tolerance: 1e-9, maxIterations: 30 })];
        checkFrames(frames, 3, 4);
        const meta = frames[frames.length - 1]!.meta;
        const fitted = meta["fitted"] as number[];
        const residual = meta["residual"] as number[];
        for (let r = 0; r < 3; r += 1) {
            for (let c = 0; c < 4; c += 1) {
                expect(fitted[r * 4 + c]! + residual[r * 4 + c]!).toBeCloseTo(matrix[r]![c]!, 10);
            }
        }
        for (let r = 0; r < 3; r += 1) {
            expect(median(residual.slice(r * 4, r * 4 + 4))).toBeCloseTo(0, 6);
        }
        for (let c = 0; c < 4; c += 1) {
            expect(median(residual.filter((_value, index) => index % 4 === c))).toBeCloseTo(0, 6);
        }
        const overall = Number(meta["overall"]);
        const rowEffects = meta["rowEffects"] as number[];
        const columnEffects = meta["columnEffects"] as number[];
        for (let r = 0; r < 3; r += 1) {
            for (let c = 0; c < 4; c += 1) {
                expect(overall + rowEffects[r]! + columnEffects[c]!).toBeCloseTo(fitted[r * 4 + c]!, 10);
            }
        }
    });

    it("moves a whole-row shift into that row effect", () => {
        const base = [...mod.run({ matrix, tolerance: 1e-9, maxIterations: 30 })];
        const shiftedMatrix = matrix.map((row, r) => row.map((value) => (r === 1 ? value + 50 : value)));
        const shifted = [...mod.run({ matrix: shiftedMatrix, tolerance: 1e-9, maxIterations: 30 })];
        const baseMeta = base[base.length - 1]!.meta;
        const shiftedMeta = shifted[shifted.length - 1]!.meta;
        const baseFitted = baseMeta["fitted"] as number[];
        const shiftedFitted = shiftedMeta["fitted"] as number[];
        for (let r = 0; r < 3; r += 1) {
            for (let c = 0; c < 4; c += 1) {
                expect(shiftedFitted[r * 4 + c]! - baseFitted[r * 4 + c]!).toBeCloseTo(r === 1 ? 50 : 0, 6);
            }
        }
        const baseResidual = baseMeta["residual"] as number[];
        const shiftedResidual = shiftedMeta["residual"] as number[];
        baseResidual.forEach((value, index) => expect(shiftedResidual[index]).toBeCloseTo(value, 6));
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
