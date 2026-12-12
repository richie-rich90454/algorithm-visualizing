/**
 * singular-spectrum-analysis.test.ts - Independent eigenpair residual oracle, invariants, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./singular-spectrum-analysis";
import type { VisualFrame } from "@/types";

interface Input {
    series: number[];
    window: number;
}

function lagCovariance(series: number[], window: number): number[][] {
    const k = series.length - window + 1;
    const matrix = Array.from({ length: window }, () => new Array(window).fill(0));
    for (let i = 0; i < window; i += 1) {
        for (let j = 0; j < window; j += 1) {
            let sum = 0;
            for (let col = 0; col < k; col += 1) {
                sum += (series[col + i] ?? 0) * (series[col + j] ?? 0);
            }
            matrix[i]![j] = sum / k;
        }
    }
    return matrix;
}

function multiply(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) => row.reduce((sum, value, j) => sum + value * (vector[j] ?? 0), 0));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Singular Spectrum Analysis", () => {
    it("reports true eigenpairs of the lag-covariance matrix", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta;
        const eigenvalues = meta["eigenvalues"] as number[];
        const eigenvectors = meta["eigenvectors"] as number[][];
        const covariance = lagCovariance(input.series, input.window);
        expect(eigenvectors.length).toBe(input.window);
        eigenvectors.forEach((vector, index) => {
            const product = multiply(covariance, vector);
            const residual = product.map((value, row) => value - (eigenvalues[index] ?? 0) * (vector[row] ?? 0));
            const norm = Math.sqrt(residual.reduce((sum, value) => sum + value * value, 0));
            expect(norm).toBeLessThan(1e-6);
        });
    });

    it("orders eigenvalues and normalizes the shares", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta;
        const eigenvalues = meta["eigenvalues"] as number[];
        const shares = meta["shares"] as number[];
        const covariance = lagCovariance(input.series, input.window);
        const trace = covariance.reduce((sum, row, index) => sum + (row[index] ?? 0), 0);
        for (let i = 0; i < eigenvalues.length; i += 1) {
            expect(eigenvalues[i]!).toBeGreaterThanOrEqual(0);
            if (i > 0) {
                expect(eigenvalues[i]!).toBeLessThanOrEqual(eigenvalues[i - 1]! + 1e-12);
            }
        }
        expect(eigenvalues.reduce((sum, value) => sum + value, 0)).toBeCloseTo(trace, 8);
        expect(shares.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 10);
    });

    it("drives the off-diagonal entries to zero", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const offFrames = frames.filter((frame) => typeof frame.meta["offDiagonal"] === "number");
        expect(offFrames.length).toBeGreaterThan(0);
        expect(Number(offFrames[offFrames.length - 1]!.meta["offDiagonal"])).toBeLessThan(1e-6);
    });

    it("keeps the reconstruction and residual consistent", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta;
        const reconstructionFrame = frames.find((frame) => Array.isArray(frame.meta["reconstruction"]));
        const reconstruction = reconstructionFrame!.meta["reconstruction"] as number[];
        const residual = input.series.map((value, index) => value - (reconstruction[index] ?? 0));
        const norm = Math.sqrt(residual.reduce((sum, value) => sum + value * value, 0));
        expect(norm).toBeCloseTo(Number(reconstructionFrame!.meta["residualNorm"]), 8);
        expect(meta["done"]).toBe(true);
    });

    it("is deterministic across runs", () => {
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
