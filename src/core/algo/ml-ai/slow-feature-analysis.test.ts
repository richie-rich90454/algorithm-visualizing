/**
 * slow-feature-analysis.test.ts - Independent eigen oracle, slowness identity,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./slow-feature-analysis";
import type { VisualFrame } from "@/types";

/** Recompute the derivative covariance and its smallest eigenpair from scratch. */
function reference(signal: number[]): { covariance: number[][]; small: number; large: number; vector: [number, number]; slowness: number } {
    const expanded = signal.map((value) => [value, value * value]);
    const mean = [0, 0].map((_, j) => expanded.reduce((sum, row) => sum + (row[j] ?? 0), 0) / expanded.length);
    const centered = expanded.map((row) => row.map((value, j) => value - (mean[j] ?? 0)));
    const std = [0, 0].map((_, j) => Math.sqrt(centered.reduce((sum, row) => sum + (row[j] ?? 0) ** 2, 0) / centered.length));
    const whitened = centered.map((row) => row.map((value, j) => value / ((std[j] ?? 0) > 1e-12 ? std[j]! : 1)));
    const deltas: number[][] = [];
    for (let t = 0; t + 1 < whitened.length; t += 1) {
        deltas.push([whitened[t + 1]![0]! - whitened[t]![0]!, whitened[t + 1]![1]! - whitened[t]![1]!]);
    }
    const a = deltas.reduce((sum, d) => sum + d[0]! ** 2, 0) / deltas.length;
    const b = deltas.reduce((sum, d) => sum + d[0]! * d[1]!, 0) / deltas.length;
    const c = deltas.reduce((sum, d) => sum + d[1]! ** 2, 0) / deltas.length;
    const half = (a + c) / 2;
    const disc = Math.sqrt(((a - c) / 2) ** 2 + b * b);
    const small = half - disc;
    const large = half + disc;
    const length = Math.hypot(b, small - a);
    const vector: [number, number] = Math.abs(b) > 1e-12 ? [b / length, (small - a) / length] : a <= c ? [1, 0] : [0, 1];
    const projection = whitened.map((row) => row[0]! * vector[0] + row[1]! * vector[1]);
    let slowness = 0;
    for (let t = 0; t + 1 < projection.length; t += 1) slowness += (projection[t + 1]! - projection[t]!) ** 2 / (projection.length - 1);
    return { covariance: [[a, b], [b, c]], small, large, vector, slowness };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Slow Feature Analysis", () => {
    it("matches an independent eigen and slowness computation", () => {
        const input = mod.defaultInput as { signal: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const expected = reference(input.signal);
        const eigenvalues = final["eigenvalues"] as number[];
        const vector = final["eigenvector"] as number[];
        expect(eigenvalues[0]!).toBeCloseTo(expected.small, 10);
        expect(eigenvalues[1]!).toBeCloseTo(expected.large, 10);
        expect(Number(final["slowness"])).toBeCloseTo(expected.slowness, 10);
        expect(Number(final["slowness"])).toBeCloseTo(expected.small, 10);
        for (let j = 0; j < 2; j += 1) {
            const applied = (expected.covariance[j]![0]! * vector[0]! + expected.covariance[j]![1]! * vector[1]!) / expected.small;
            expect(applied).toBeCloseTo(vector[j]!, 9);
        }
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
