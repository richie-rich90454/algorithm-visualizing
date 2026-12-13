/**
 * goldfeld-quandt-test.test.ts - Independent least squares and F ratio,
 * numerical p-value check, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./goldfeld-quandt-test";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    y: number[];
    drop: number;
}

/** Least squares through the explicit 2 by 2 normal equations. */
function fit(x: number[], y: number[]): number {
    const n = x.length;
    const sx = x.reduce((s, v) => s + v, 0);
    const sy = y.reduce((s, v) => s + v, 0);
    const sxx = x.reduce((s, v) => s + v * v, 0);
    const sxy = x.reduce((s, v, i) => s + v * y[i]!, 0);
    const determinant = n * sxx - sx * sx;
    const intercept = (sy * sxx - sx * sxy) / determinant;
    const slope = (n * sxy - sx * sy) / determinant;
    return y.reduce((rss, value, i) => rss + (value - intercept - slope * x[i]!) ** 2, 0);
}

/** Beta density integral by Simpson's rule, used to check the p-value. */
function numericBetaTail(f: number, d1: number, d2: number): number {
    const x = (d1 * f) / (d1 * f + d2);
    const a = d1 / 2;
    const b = d2 / 2;
    const density = (t: number): number =>
        t <= 0 || t >= 1 ? 0 : Math.pow(t, a - 1) * Math.pow(1 - t, b - 1);
    const integrate = (upper: number): number => {
        const intervals = 4000;
        const h = upper / intervals;
        let total = density(0) + density(upper);
        for (let i = 1; i < intervals; i += 1) {
            total += (i % 2 === 0 ? 2 : 4) * density(i * h);
        }
        return (total * h) / 3;
    };
    return 1 - integrate(x) / integrate(1);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Goldfeld-Quandt Test", () => {
    it("matches an independent two-group F ratio", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.x.length);
        const pairs = input.x.map((value, index) => ({ x: value, y: input.y[index]! })).sort((a, b) => a.x - b.x);
        const n = pairs.length;
        const lowEnd = Math.floor((n - input.drop) / 2);
        const low = pairs.slice(0, lowEnd);
        const high = pairs.slice(lowEnd + input.drop);
        const rssLow = fit(low.map((p) => p.x), low.map((p) => p.y));
        const rssHigh = fit(high.map((p) => p.x), high.map((p) => p.y));
        const df1 = high.length - 2;
        const df2 = low.length - 2;
        const expected = (rssHigh / df1) / (rssLow / df2);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["f"])).toBeCloseTo(expected, 10);
        expect(Number(meta?.["rssLow"])).toBeCloseTo(rssLow, 10);
        expect(Number(meta?.["rssHigh"])).toBeCloseTo(rssHigh, 10);
    });

    it("agrees with numerical integration of the F tail", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]?.meta;
        const f = Number(meta?.["f"]);
        const df1 = Number(meta?.["df1"]);
        const df2 = Number(meta?.["df2"]);
        const p = Number(meta?.["pValue"]);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
        expect(p).toBeCloseTo(numericBetaTail(f, df1, df2), 4);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a[a.length - 1]?.meta).toEqual(b[b.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
