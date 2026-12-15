/**
 * mann-kendall-trend-test.test.ts - Pairwise oracle, ties, p-value, shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./mann-kendall-trend-test";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBe(2 * n + 4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const lines = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(lines.size).toBe(mod.pseudocode?.length);
}

/** Independent pairwise score and tie-corrected variance. */
function reference(series: number[]): { s: number; variance: number } {
    let s = 0;
    for (let i = 0; i < series.length; i += 1) {
        for (let j = i + 1; j < series.length; j += 1) {
            s += Math.sign((series[j] ?? 0) - (series[i] ?? 0));
        }
    }
    const groups = new Map<number, number>();
    for (const value of series) {
        groups.set(value, (groups.get(value) ?? 0) + 1);
    }
    let tie = 0;
    for (const count of groups.values()) {
        tie += count * (count - 1) * (2 * count + 5);
    }
    const n = series.length;
    return { s, variance: (n * (n - 1) * (2 * n + 5) - tie) / 18 };
}

/** Normal CDF by Simpson integration of the density. */
function normalCdf(z: number): number {
    const steps = 2000;
    const h = z / steps;
    let total = 0;
    for (let i = 0; i <= steps; i += 1) {
        const t = i * h;
        const weight = i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2;
        total += weight * Math.exp(-0.5 * t * t);
    }
    return 0.5 + ((total * h) / 3) / Math.sqrt(2 * Math.PI);
}

describe("Mann-Kendall Trend Test", () => {
    it("scores a strictly increasing series at the maximum", () => {
        const series = [1, 2, 3, 4, 5, 6, 7, 8];
        const frames = [...mod.run({ series })];
        checkFrames(frames, series.length);
        const final = frames[frames.length - 1]!;
        expect(Number(final.meta["S"])).toBe(28);
        expect(Number(final.meta["tau"])).toBeCloseTo(1, 12);
        const variance = (8 * 7 * 21) / 18;
        expect(Number(final.meta["variance"])).toBeCloseTo(variance, 10);
        expect(Number(final.meta["z"])).toBeCloseTo(27 / Math.sqrt(variance), 10);
    });

    it("flips the sign when the series is reversed", () => {
        const forward = [...mod.run({ series: [1, 2, 3, 4, 5, 6] })];
        const backward = [...mod.run({ series: [6, 5, 4, 3, 2, 1] })];
        expect(Number(forward[forward.length - 1]?.meta["S"])).toBe(
            -Number(backward[backward.length - 1]?.meta["S"]),
        );
    });

    it("matches the reference score and variance with ties", () => {
        const series = [1, 2, 2, 3, 4, 4, 5];
        const frames = [...mod.run({ series })];
        checkFrames(frames, series.length);
        const final = frames[frames.length - 1]!;
        const expected = reference(series);
        expect(Number(final.meta["S"])).toBe(expected.s);
        expect(Number(final.meta["variance"])).toBeCloseTo(expected.variance, 10);
    });

    it("computes the two-sided p-value from the normal tail", () => {
        const frames = [...mod.run({ series: [1, 3, 2, 5, 4, 7, 6, 9] })];
        checkFrames(frames, 8);
        const final = frames[frames.length - 1]!;
        const z = Number(final.meta["z"]);
        const expected = 2 * (1 - normalCdf(Math.abs(z)));
        expect(Number(final.meta["pValue"])).toBeCloseTo(expected, 5);
    });

    it("is deterministic for a fixed seed", () => {
        const input = { length: 10, trend: 0.4, noise: 1, seed: 3 };
        const a = [...mod.run(input)];
        const b = [...mod.run(input)];
        expect(a[a.length - 1]?.meta["S"]).toBe(b[b.length - 1]?.meta["S"]);
        expect(a[a.length - 1]?.meta["pValue"]).toBe(b[b.length - 1]?.meta["pValue"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(2 * 12 + 4);
        expect(generator.next().done).toBe(true);
    });
});
