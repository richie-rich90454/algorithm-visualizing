/**
 * isotonic-regression.test.ts - Exhaustive partition oracle, KKT monotonicity,
 * frame shape, coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { isotonicFit } from "./isotonic-regression";
import type { VisualFrame } from "@/types";

/** Brute force: try every contiguous partition and keep the best ordered one. */
function bruteForce(values: number[], weights: number[]): number[] {
    const n = values.length;
    let best = Infinity;
    let bestFit = new Array<number>(n).fill(0);
    for (let mask = 0; mask < 1 << Math.max(0, n - 1); mask += 1) {
        const blocks: [number, number][] = [];
        let start = 0;
        for (let i = 0; i < n - 1; i += 1) {
            if (mask & (1 << i)) {
                blocks.push([start, i]);
                start = i + 1;
            }
        }
        blocks.push([start, n - 1]);
        const means = blocks.map(([a, b]) => {
            let sum = 0;
            let weight = 0;
            for (let i = a; i <= b; i += 1) {
                sum += values[i]! * weights[i]!;
                weight += weights[i]!;
            }
            return sum / weight;
        });
        const ordered = means.every((value, i) => i === 0 || value >= means[i - 1]! - 1e-12);
        if (!ordered) continue;
        const fit = new Array<number>(n).fill(0);
        blocks.forEach(([a, b], k) => {
            for (let i = a; i <= b; i += 1) fit[i] = means[k]!;
        });
        const sse = values.reduce((sum, value, i) => sum + weights[i]! * (value - fit[i]!) ** 2, 0);
        if (sse < best) {
            best = sse;
            bestFit = fit;
        }
    }
    return bestFit;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const seen = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Isotonic Regression", () => {
    it("matches an exhaustive partition search on weighted data", () => {
        const values = [3, 1, 2, 1.5, 4, 3, 5];
        const weights = [1, 2, 1, 3, 1, 2, 1];
        const result = isotonicFit(values, weights);
        expect(result.fitted).toEqual(bruteForce(values, weights));
        for (let i = 1; i < result.fitted.length; i += 1) {
            expect(result.fitted[i]!).toBeGreaterThanOrEqual(result.fitted[i - 1]! - 1e-12);
        }
        const direct = values.reduce((sum, value, i) => sum + weights[i]! * (value - result.fitted[i]!) ** 2, 0);
        expect(result.rss).toBeCloseTo(direct, 12);
    });

    it("leaves already monotone data unchanged and reduces the residual", () => {
        const monotone = isotonicFit([1, 2, 2.5, 4], [1, 1, 1, 1]);
        expect(monotone.fitted).toEqual([1, 2, 2.5, 4]);
        const noisy = [2, 0, 1, 0, 3];
        const raw = noisy.reduce((sum, value) => sum + value * value, 0);
        const result = isotonicFit(noisy, [1, 1, 1, 1, 1]);
        const fitted = result.fitted.reduce((sum, value) => sum + value * value, 0);
        expect(result.rss).toBeLessThanOrEqual(raw);
        expect(fitted).toBeLessThanOrEqual(raw);
    });

    it("emits deterministic, well-formed frames covering every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 7);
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
