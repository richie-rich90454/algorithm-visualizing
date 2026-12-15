/**
 * nystrom-approximation.test.ts - Independent reconstruction oracle, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./nystrom-approximation";
import type { VisualFrame } from "@/types";

interface Input {
    xs: number[];
    targets: number[];
    landmarks: number;
    sigma: number;
    lambda: number;
}

/** Independent dense solve with Gaussian elimination. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        [a[col], a[pivot]] = [a[pivot] ?? [], a[col] ?? []];
        const diagonal = a[col]?.[col] ?? 1;
        for (let j = col; j <= n; j += 1) {
            a[col]![j] = (a[col]?.[j] ?? 0) / diagonal;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            for (let j = col; j <= n; j += 1) {
                a[row]![j] = (a[row]?.[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

function referenceError(xs: number[], landmarks: number, sigma: number): number {
    const n = xs.length;
    const m = Math.max(2, Math.min(n, landmarks));
    const indices: number[] = [];
    for (let i = 0; i < m; i += 1) {
        indices.push(Math.round((i * (n - 1)) / (m - 1)));
    }
    const k = (a: number, b: number): number => Math.exp(-((a - b) * (a - b)) / (2 * sigma * sigma));
    const full = xs.map((a) => xs.map((b) => k(a, b)));
    const kmm = indices.map((r) => indices.map((c) => k(xs[r] ?? 0, xs[c] ?? 0)));
    const inverse = indices.map((_, col) => solve(kmm, indices.map((__, row) => (row === col ? 1 : 0))));
    const knm = xs.map((a) => indices.map((c) => k(a, xs[c] ?? 0)));
    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            let reconstructed = 0;
            for (let a = 0; a < m; a += 1) {
                for (let b = 0; b < m; b += 1) {
                    reconstructed += (knm[i]?.[a] ?? 0) * (inverse[a]?.[b] ?? 0) * (knm[j]?.[b] ?? 0);
                }
            }
            const difference = (full[i]?.[j] ?? 0) - reconstructed;
            numerator += difference * difference;
            denominator += (full[i]?.[j] ?? 0) * (full[i]?.[j] ?? 0);
        }
    }
    return Math.sqrt(numerator / denominator);
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBe(
            Number(frame.meta["rows"]) * Number(frame.meta["cols"]),
        );
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Nystrom Kernel Approximation", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent reconstruction oracle", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["relativeError"])).toBeCloseTo(
            referenceError(input.xs, input.landmarks, input.sigma),
            10,
        );
    });

    it("is exact when every point is a landmark", () => {
        const frames = [...mod.run({ ...input, landmarks: input.xs.length })];
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["relativeError"])).toBeLessThan(1e-10);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
