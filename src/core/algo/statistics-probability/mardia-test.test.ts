/**
 * mardia-test.test.ts - Independent moments, affine invariance, frames.
 */

import { describe, expect, it } from "vitest";
import mod, { chiSquareUpper, normalCdf } from "./mardia-test";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function meanAndCovariance(data: Matrix): { mean: number[]; covariance: Matrix } {
    const n = data.length;
    const p = data[0]!.length;
    const mean = new Array<number>(p).fill(0);
    for (const row of data) {
        for (let j = 0; j < p; j += 1) {
            mean[j] = (mean[j] ?? 0) + (row[j] ?? 0) / n;
        }
    }
    const covariance: Matrix = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    for (const row of data) {
        for (let j = 0; j < p; j += 1) {
            for (let k = 0; k < p; k += 1) {
                covariance[j]![k] =
                    (covariance[j]?.[k] ?? 0) +
                    (((row[j] ?? 0) - (mean[j] ?? 0)) * ((row[k] ?? 0) - (mean[k] ?? 0))) / n;
            }
        }
    }
    return { mean, covariance };
}

function inverse2x2(m: Matrix): Matrix {
    const det = (m[0]![0] ?? 0) * (m[1]![1] ?? 0) - (m[0]![1] ?? 0) * (m[1]![0] ?? 0);
    return [
        [(m[1]![1] ?? 0) / det, -(m[0]![1] ?? 0) / det],
        [-(m[1]![0] ?? 0) / det, (m[0]![0] ?? 0) / det],
    ];
}

function moments(data: Matrix): { skewness: number; kurtosis: number } {
    const { mean, covariance } = meanAndCovariance(data);
    const inverse = inverse2x2(covariance);
    const distances = data.map((row) => {
        let value = 0;
        for (let j = 0; j < 2; j += 1) {
            for (let k = 0; k < 2; k += 1) {
                value +=
                    ((row[j] ?? 0) - (mean[j] ?? 0)) *
                    (inverse[j]?.[k] ?? 0) *
                    ((row[k] ?? 0) - (mean[k] ?? 0));
            }
        }
        return value;
    });
    const n = data.length;
    // Textbook Mardia skewness b1 = (1/n^2) sum_ij g_ij^3 over all cross pairs.
    const whitened = data.map((row) => [
        (inverse[0]?.[0] ?? 0) * ((row[0] ?? 0) - (mean[0] ?? 0)) +
            (inverse[0]?.[1] ?? 0) * ((row[1] ?? 0) - (mean[1] ?? 0)),
        (inverse[1]?.[0] ?? 0) * ((row[0] ?? 0) - (mean[0] ?? 0)) +
            (inverse[1]?.[1] ?? 0) * ((row[1] ?? 0) - (mean[1] ?? 0)),
    ]);
    let skewSum = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            const g =
                ((data[i]?.[0] ?? 0) - (mean[0] ?? 0)) * (whitened[j]?.[0] ?? 0) +
                ((data[i]?.[1] ?? 0) - (mean[1] ?? 0)) * (whitened[j]?.[1] ?? 0);
            skewSum += g ** 3;
        }
    }
    return {
        skewness: skewSum / (n * n),
        kurtosis: distances.reduce((sum, d) => sum + d ** 2, 0) / n,
    };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities).toHaveLength(index === 0 ? n : n + 1);
        expect(frame.edges).toHaveLength(index === 0 ? 0 : n);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("MardiaTest", () => {
    it("computes the moments from the Mahalanobis distances", () => {
        const input = mod.defaultInput as { data: Matrix };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.data.length);
        const meta = frames[frames.length - 1]!.meta;
        const oracle = moments(input.data);
        expect(Number(meta["skewness"])).toBeCloseTo(oracle.skewness, 9);
        expect(Number(meta["kurtosis"])).toBeCloseTo(oracle.kurtosis, 9);
        expect(Number(meta["skewP"])).toBeGreaterThanOrEqual(0);
        expect(Number(meta["skewP"])).toBeLessThanOrEqual(1);
        expect(Number(meta["kurtP"])).toBeGreaterThanOrEqual(0);
        expect(Number(meta["kurtP"])).toBeLessThanOrEqual(1);
    });

    it("is invariant under an invertible affine transformation", () => {
        const input = mod.defaultInput as { data: Matrix };
        const a: Matrix = [
            [2, 1],
            [0.5, 3],
        ];
        const shift = [4, -2];
        const transformed = input.data.map((row) => [
            (a[0]![0] ?? 0) * (row[0] ?? 0) + (a[0]![1] ?? 0) * (row[1] ?? 0) + (shift[0] ?? 0),
            (a[1]![0] ?? 0) * (row[0] ?? 0) + (a[1]![1] ?? 0) * (row[1] ?? 0) + (shift[1] ?? 0),
        ]);
        const original = [...mod.run(input)];
        const moved = [...mod.run({ data: transformed })];
        const before = original[original.length - 1]!.meta;
        const after = moved[moved.length - 1]!.meta;
        expect(Number(after["skewness"])).toBeCloseTo(Number(before["skewness"]), 8);
        expect(Number(after["kurtosis"])).toBeCloseTo(Number(before["kurtosis"]), 8);
    });

    it("has a chi-square tail and a normal tail with known values", () => {
        for (const x of [0.5, 1, 3]) {
            expect(chiSquareUpper(2, x)).toBeCloseTo(Math.exp(-x / 2), 8);
        }
        expect(normalCdf(0)).toBeCloseTo(0.5, 6);
        expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
        expect(normalCdf(-1)).toBeCloseTo(0.1587, 4);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
