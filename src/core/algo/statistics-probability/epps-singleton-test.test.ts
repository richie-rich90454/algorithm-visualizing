/**
 * epps-singleton-test.test.ts - independent characteristic-function oracle,
 * symmetry, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./epps-singleton-test";
import type { VisualFrame } from "@/types";

function invert(matrix: number[][]): number[][] {
    const n = matrix.length;
    const aug = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_v, j) => (i === j ? 1 : 0))]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(aug[row]?.[col] ?? 0) > Math.abs(aug[pivot]?.[col] ?? 0)) pivot = row;
        }
        const tmp = aug[col] as number[];
        aug[col] = aug[pivot] as number[];
        aug[pivot] = tmp;
        const head = aug[col] as number[];
        const value = head[col] ?? 0;
        for (let j = 0; j < 2 * n; j += 1) head[j] = (head[j] ?? 0) / value;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const target = aug[row] as number[];
            const factor = target[col] ?? 0;
            for (let j = 0; j < 2 * n; j += 1) target[j] = (target[j] ?? 0) - factor * (head[j] ?? 0);
        }
    }
    return aug.map((row) => row.slice(n));
}

function oracle(x: number[], y: number[]): { statistic: number; pValue: number } {
    const n = x.length;
    const m = y.length;
    const pooled = [...x, ...y];
    const mean = pooled.reduce((sum, value) => sum + value, 0) / pooled.length;
    const sd = Math.sqrt(pooled.reduce((sum, value) => sum + (value - mean) ** 2, 0) / pooled.length) || 1;
    const zx = x.map((value) => (value - mean) / sd);
    const zy = y.map((value) => (value - mean) / sd);
    const frequencies = [0.4, 0.8];
    const features = (sample: number[]): number[][] => sample.map((value) => frequencies.flatMap((t) => [Math.cos(t * value), Math.sin(t * value)]));
    const ux = features(zx);
    const uy = features(zy);
    const means = (rows: number[][]): number[] => Array.from({ length: rows[0]?.length ?? 0 }, (_v, j) => rows.reduce((sum, row) => sum + (row[j] ?? 0), 0) / rows.length);
    const mx = means(ux);
    const my = means(uy);
    const difference = mx.map((value, j) => value - (my[j] ?? 0));
    const covariance = (rows: number[][]): number[][] => {
        const dim = rows[0]?.length ?? 0;
        const center = means(rows);
        const out = Array.from({ length: dim }, () => new Array<number>(dim).fill(0));
        for (const row of rows) {
            for (let a = 0; a < dim; a += 1) {
                for (let b = 0; b < dim; b += 1) out[a]![b] = (out[a]?.[b] ?? 0) + ((row[a] ?? 0) - (center[a] ?? 0)) * ((row[b] ?? 0) - (center[b] ?? 0));
            }
        }
        for (let a = 0; a < dim; a += 1) for (let b = 0; b < dim; b += 1) out[a]![b] = (out[a]?.[b] ?? 0) / rows.length;
        return out;
    };
    const covX = covariance(ux);
    const covY = covariance(uy);
    const omega = covX.map((row, a) => row.map((value, b) => value / n + (covY[a]?.[b] ?? 0) / m + (a === b ? 1e-9 : 0)));
    const inverse = invert(omega);
    let quadratic = 0;
    for (let a = 0; a < difference.length; a += 1) {
        for (let b = 0; b < difference.length; b += 1) quadratic += (difference[a] ?? 0) * (inverse[a]?.[b] ?? 0) * (difference[b] ?? 0);
    }
    const statistic = ((n * m) / (n + m)) * quadratic;
    const pValue = Math.min(1, Math.max(0, Math.exp(-statistic / 2) * (1 + statistic / 2)));
    return { statistic, pValue };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(10);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Epps-Singleton Test", () => {
    it("matches an independent characteristic-function oracle", () => {
        const input = mod.defaultInput as { x: number[]; y: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracle(input.x, input.y);
        const final = frames.at(-1)?.meta;
        expect(Number(final?.["statistic"])).toBeCloseTo(expected.statistic, 7);
        expect(Number(final?.["pValue"])).toBeCloseTo(expected.pValue, 7);
    });

    it("is symmetric in the two samples and returns a valid p-value", () => {
        const input = mod.defaultInput as { x: number[]; y: number[] };
        const forward = [...mod.run(input)].at(-1)?.meta;
        const backward = [...mod.run({ x: input.y, y: input.x })].at(-1)?.meta;
        expect(Number(backward?.["statistic"])).toBeCloseTo(Number(forward?.["statistic"]), 7);
        const pValue = Number(forward?.["pValue"]);
        expect(pValue).toBeGreaterThanOrEqual(0);
        expect(pValue).toBeLessThanOrEqual(1);
        expect(Number(forward?.["statistic"])).toBeGreaterThanOrEqual(0);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
