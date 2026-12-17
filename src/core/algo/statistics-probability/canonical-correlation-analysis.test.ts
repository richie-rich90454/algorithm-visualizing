/**
 * canonical-correlation-analysis.test.ts - Independent 2x2 eigen oracle,
 * weight-correlation check, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./canonical-correlation-analysis";
import type { VisualFrame } from "@/types";

type Input = { x: number[][]; y: number[][]; components: number };

function center(matrix: number[][]): number[][] {
    const columns = matrix[0]!.length;
    const means = Array.from(
        { length: columns },
        (_unused, column) => matrix.reduce((sum, row) => sum + row[column]!, 0) / matrix.length,
    );
    return matrix.map((row) => row.map((value, column) => value - means[column]!));
}

function covariance(left: number[][], right: number[][]): number[][] {
    const n = left.length;
    const p = left[0]!.length;
    const q = right[0]!.length;
    const result = Array.from({ length: p }, () => new Array(q).fill(0));
    for (let t = 0; t < n; t += 1) {
        for (let i = 0; i < p; i += 1) {
            for (let j = 0; j < q; j += 1) {
                result[i]![j] += left[t]![i]! * right[t]![j]!;
            }
        }
    }
    return result.map((row) => row.map((value) => value / (n - 1)));
}

function multiply(a: number[][], b: number[][]): number[][] {
    return a.map((row) =>
        b[0]!.map((_unused, j) => row.reduce((sum, value, k) => sum + value * b[k]![j]!, 0)),
    );
}

function inverse2(m: number[][]): number[][] {
    const det = m[0]![0]! * m[1]![1]! - m[0]![1]! * m[1]![0]!;
    return [
        [m[1]![1]! / det, -m[0]![1]! / det],
        [-m[1]![0]! / det, m[0]![0]! / det],
    ];
}

function dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, index) => sum + value * b[index]!, 0);
}

function correlation(a: number[], b: number[]): number {
    const meanA = a.reduce((sum, value) => sum + value, 0) / a.length;
    const meanB = b.reduce((sum, value) => sum + value, 0) / b.length;
    let numerator = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i += 1) {
        const da = a[i]! - meanA;
        const db = b[i]! - meanB;
        numerator += da * db;
        normA += da * da;
        normB += db * db;
    }
    return numerator / Math.sqrt(normA * normB);
}

function checkFrames(frames: VisualFrame[], cells: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.length).toBe(cells);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Canonical Correlation Analysis", () => {
    it("matches the eigenvalues of Sxx^-1 Sxy Syy^-1 Syx", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.x[0]!.length * input.y[0]!.length);
        const x = center(input.x);
        const y = center(input.y);
        const sxx = covariance(x, x);
        const syy = covariance(y, y);
        const sxy = covariance(x, y);
        const matrix = multiply(multiply(multiply(inverse2(sxx), sxy), inverse2(syy)), [
            [sxy[0]![0]!, sxy[1]![0]!],
            [sxy[0]![1]!, sxy[1]![1]!],
        ]);
        const trace = matrix[0]![0]! + matrix[1]![1]!;
        const det = matrix[0]![0]! * matrix[1]![1]! - matrix[0]![1]! * matrix[1]![0]!;
        const discriminant = Math.sqrt(Math.max(0, trace * trace - 4 * det));
        const eigenvalues = [(trace + discriminant) / 2, (trace - discriminant) / 2]
            .map((value) => Math.max(0, Math.min(1, value)))
            .sort((a, b) => b - a);

        const final = frames[frames.length - 1]?.meta;
        const correlations = final?.["correlations"] as number[];
        expect(correlations).toHaveLength(2);
        for (let i = 0; i < 2; i += 1) {
            expect(correlations[i]).toBeCloseTo(Math.sqrt(eigenvalues[i]!), 4);
            expect(correlations[i]).toBeGreaterThanOrEqual(0);
            expect(correlations[i]).toBeLessThanOrEqual(1);
        }
    });

    it("reports weights whose correlation achieves the canonical value", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const correlations = final?.["correlations"] as number[];
        const weightsX = final?.["weightsX"] as number[][];
        const weightsY = final?.["weightsY"] as number[][];
        const x = center(input.x);
        const y = center(input.y);
        for (let component = 0; component < correlations.length; component += 1) {
            const projectionX = x.map((row) => dot(row, weightsX[component]!));
            const projectionY = y.map((row) => dot(row, weightsY[component]!));
            expect(Math.abs(correlation(projectionX, projectionY))).toBeCloseTo(
                correlations[component]!,
                4,
            );
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        const first = [...generator];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        expect(generator.next().done).toBe(true);
    });
});
