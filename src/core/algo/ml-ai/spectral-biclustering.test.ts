/**
 * spectral-biclustering.test.ts - Independent centering, singular-vector fixed
 * point, block-mean recomputation, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./spectral-biclustering";
import type { VisualFrame } from "@/types";

interface Input {
    matrix: number[][];
    seed: number;
    iterations: number;
}

function center(matrix: number[][]): number[][] {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    const rowMeans = matrix.map((row) => row.reduce((a, b) => a + b, 0) / cols);
    const colMeans = Array.from({ length: cols }, (_, c) =>
        matrix.reduce((sum, row) => sum + (row[c] ?? 0), 0) / rows,
    );
    const grand = matrix.reduce((sum, row) => sum + row.reduce((a, b) => a + b, 0), 0) / (rows * cols);
    return matrix.map((row, r) => row.map((value, c) => value - (rowMeans[r] ?? 0) - (colMeans[c] ?? 0) + grand));
}

function matVec(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) => row.reduce((sum, value, j) => sum + value * (vector[j] ?? 0), 0));
}

function normalize(vector: number[]): number[] {
    const length = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    return length < 1e-12 ? vector.slice() : vector.map((value) => value / length);
}

function dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.length).toBe((rows + 1) * (cols + 1));
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("SpectralBiclustering", () => {
    it("centers the matrix so every row and column sums to zero", () => {
        const input = mod.defaultInput as Input;
        const centered = center(input.matrix);
        for (const row of centered) {
            expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
        }
        const cols = input.matrix[0]?.length ?? 0;
        for (let c = 0; c < cols; c += 1) {
            let sum = 0;
            for (const row of centered) sum += row[c] ?? 0;
            expect(sum).toBeCloseTo(0, 9);
        }
    });

    it("converges to a singular-vector fixed point", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.matrix.length, input.matrix[0]?.length ?? 0);
        const final = frames[frames.length - 1]?.meta;
        const u = final?.["u"] as number[];
        const v = final?.["v"] as number[];
        const centered = center(input.matrix);
        const transposed = Array.from({ length: centered[0]?.length ?? 0 }, (_, c) =>
            centered.map((row) => row[c] ?? 0),
        );
        // Unit vectors are equal up to sign, so compare absolute alignment.
        expect(Math.abs(dot(normalize(v), normalize(matVec(transposed, u))))).toBeCloseTo(1, 6);
        expect(Math.abs(dot(normalize(u), normalize(matVec(centered, v))))).toBeCloseTo(1, 6);
    });

    it("reports block means that match the sign groups", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const rowGroups = final?.["rowGroups"] as number[];
        const colGroups = final?.["colGroups"] as number[];
        const blockMeans = final?.["blockMeans"] as number[];
        const sums = [0, 0, 0, 0];
        const counts = [0, 0, 0, 0];
        input.matrix.forEach((row, r) => {
            row.forEach((value, c) => {
                const block = (rowGroups[r] ?? 0) * 2 + (colGroups[c] ?? 0);
                sums[block] = (sums[block] ?? 0) + value;
                counts[block] = (counts[block] ?? 0) + 1;
            });
        });
        sums.forEach((sum, i) => {
            expect(blockMeans[i]).toBeCloseTo(sum / (counts[i] ?? 1), 9);
        });
    });

    it("is deterministic for the same seed", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
