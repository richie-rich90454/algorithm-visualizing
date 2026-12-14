/**
 * knockoff-filter.test.ts - Exchangeability, W statistics, and threshold
 * checked against independent matrix computations, plus shape and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./knockoff-filter";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

/** Gauss-Jordan inverse, independent of the module's elimination solver. */
function inverse(matrix: Matrix): Matrix {
    const n = matrix.length;
    const a = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        [a[col], a[pivot]] = [a[pivot] ?? [], a[col] ?? []];
        const lead = a[col]?.[col] ?? 1;
        for (let k = 0; k < 2 * n; k += 1) {
            if (a[col]) {
                a[col][k] = (a[col]?.[k] ?? 0) / lead;
            }
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            for (let k = 0; k < 2 * n; k += 1) {
                if (a[row]) {
                    a[row][k] = (a[row]?.[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
                }
            }
        }
    }
    return a.map((row) => row.slice(n));
}

function matVec(matrix: Matrix, vector: number[]): number[] {
    return matrix.map((row) => row.reduce((sum, value, j) => sum + value * (vector[j] ?? 0), 0));
}

function crossCov(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    const p = a[0]?.length ?? 0;
    const m = b[0]?.length ?? 0;
    return Array.from({ length: p }, (_, i) =>
        Array.from({ length: m }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < n; k += 1) {
                sum += (a[k]?.[i] ?? 0) * (b[k]?.[j] ?? 0);
            }
            return sum / n;
        }),
    );
}

function checkFrames(frames: VisualFrame[], p: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(p);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Knockoff Filter", () => {
    it("builds knockoffs with the exchangeable covariance", () => {
        const frames = [...mod.run({ ...(mod.defaultInput as Record<string, unknown>), n: 200 })];
        checkFrames(frames, 5);
        const scale = Number(frames.find((frame) => frame.codeLineNumber === 2)?.meta["s"]);
        const data = frames.find((frame) => frame.codeLineNumber === 3)?.meta;
        const x = data?.["X"] as Matrix;
        const knockoffs = data?.["knockoffs"] as Matrix;
        const sigma = crossCov(x, x);
        const cross = crossCov(x, knockoffs);
        const knockoffCov = crossCov(knockoffs, knockoffs);
        for (let i = 0; i < sigma.length; i += 1) {
            for (let j = 0; j < sigma.length; j += 1) {
                const expected = (sigma[i]?.[j] ?? 0) - (i === j ? scale : 0);
                expect(Math.abs((cross[i]?.[j] ?? 0) - expected)).toBeLessThan(0.2);
                expect(Math.abs((knockoffCov[i]?.[j] ?? 0) - (sigma[i]?.[j] ?? 0))).toBeLessThan(0.2);
            }
        }
    });

    it("computes W and the knockoff+ threshold independently", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const data = frames.find((frame) => frame.codeLineNumber === 3)?.meta;
        const x = data?.["X"] as Matrix;
        const y = data?.["y"] as number[];
        const knockoffs = data?.["knockoffs"] as Matrix;
        const p = x[0]?.length ?? 0;
        const design = x.map((row, i) => [...row, ...(knockoffs[i] ?? [])]);
        const gram: Matrix = Array.from({ length: 2 * p }, (_, i) =>
            Array.from({ length: 2 * p }, (_, j) => {
                let sum = 0;
                for (let k = 0; k < design.length; k += 1) {
                    sum += (design[k]?.[i] ?? 0) * (design[k]?.[j] ?? 0);
                }
                return sum;
            }),
        );
        const rhs = Array.from({ length: 2 * p }, (_, i) =>
            design.reduce((sum, row, k) => sum + (row[i] ?? 0) * (y[k] ?? 0), 0),
        );
        const beta = matVec(inverse(gram), rhs);
        const w = Array.from({ length: p }, (_, j) => Math.abs(beta[j] ?? 0) - Math.abs(beta[j + p] ?? 0));

        const reported = frames.find((frame) => frame.codeLineNumber === 5)?.meta["w"] as number[];
        for (let j = 0; j < p; j += 1) {
            expect(reported[j]).toBeCloseTo(w[j] ?? 0, 10);
        }

        const q = 0.2;
        let threshold = Infinity;
        const candidates = [...new Set(w.filter((value) => value > 0))].sort((a, b) => a - b);
        for (const candidate of candidates) {
            const positives = w.filter((value) => value >= candidate).length;
            const negatives = w.filter((value) => value <= -candidate).length;
            if ((1 + negatives) / Math.max(1, positives) <= q) {
                threshold = candidate;
                break;
            }
        }
        const selected = w
            .map((value, index) => (value >= threshold ? index : -1))
            .filter((index) => index >= 0);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["selected"]).toEqual(selected);
        if (threshold === Infinity) {
            expect(final?.["threshold"]).toBe("none");
        } else {
            expect(Number(final?.["threshold"])).toBeCloseTo(threshold, 10);
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
