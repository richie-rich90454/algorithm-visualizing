/**
 * multiple-kernel-learning.test.ts - Independent KRR oracle, dense-grid
 * optimality, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./multiple-kernel-learning";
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
        const lead = a[col]?.[col] ?? 0;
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

function looOracle(points: number[][], y: number[], eta: number, gamma: number, lambda: number): number {
    const n = points.length;
    const kernel: Matrix = [];
    for (let i = 0; i < n; i += 1) {
        kernel.push([]);
        for (let j = 0; j < n; j += 1) {
            const a = points[i] ?? [];
            const b = points[j] ?? [];
            let dot = 0;
            let distance = 0;
            for (let d = 0; d < Math.max(a.length, b.length); d += 1) {
                dot += (a[d] ?? 0) * (b[d] ?? 0);
                distance += ((a[d] ?? 0) - (b[d] ?? 0)) ** 2;
            }
            (kernel[i] as number[]).push(eta * dot + (1 - eta) * Math.exp(-gamma * distance));
        }
    }
    const h = kernel.map((row, i) => row.map((value, j) => value + (i === j ? lambda : 0)));
    const alpha = matVec(inverse(h), y);
    let total = 0;
    for (let i = 0; i < n; i += 1) {
        const residual = (alpha[i] ?? 0) / (h[i]?.[i] ?? 1);
        total += residual * residual;
    }
    return total / n;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Multiple Kernel Learning", () => {
    const input = mod.defaultInput as {
        points?: number[][];
        y?: number[];
        gamma?: number;
        lambda?: number;
        candidates?: number;
    };
    const points = [
        [-1, -1],
        [-1, 0],
        [-0.5, 0.5],
        [0, -1],
        [0, 0.5],
        [0.5, 0],
        [1, -1],
        [1, 1],
    ];
    const y = [-1, -0.6, 0.1, -0.9, 0.4, 0.6, 0.2, 1];
    const gamma = input.gamma ?? 0.5;
    const lambda = input.lambda ?? 0.1;

    it("reports the oracle LOO error at every candidate", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (const frame of frames) {
            if (frame.codeLineNumber === 4) {
                const eta = Number(frame.meta["eta"]);
                expect(Number(frame.meta["loo"])).toBeCloseTo(
                    looOracle(points, y, eta, gamma, lambda),
                    10,
                );
            }
        }
    });

    it("is within a fine grid's optimum", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        let best = Infinity;
        for (let k = 0; k <= 200; k += 1) {
            best = Math.min(best, looOracle(points, y, k / 200, gamma, lambda));
        }
        expect(Number(final?.["bestLoo"]) - best).toBeLessThan(0.05);
        expect(Number(final?.["bestLoo"])).toBeGreaterThanOrEqual(best - 1e-12);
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
