/**
 * yuen-test.test.ts - Independent trimmed-mean oracle, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./yuen-test";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    y: number[];
    trim: number;
}

function summarize(sample: number[], trim: number) {
    const sorted = [...sample].sort((a, b) => a - b);
    const n = sorted.length;
    const g = Math.min(Math.floor(trim * n), Math.floor((n - 1) / 2));
    const h = n - 2 * g;
    const trimmedMean = sorted.slice(g, n - g).reduce((a, b) => a + b, 0) / h;
    const winsorized = sorted.map((v, i) =>
        i < g ? sorted[g] ?? v : i >= n - g ? sorted[n - g - 1] ?? v : v,
    );
    const winsorizedMean = winsorized.reduce((a, b) => a + b, 0) / n;
    const winsorizedSS = winsorized.reduce((s, v) => s + (v - winsorizedMean) ** 2, 0);
    const d = winsorizedSS / (h * (h - 1));
    return { g, h, trimmedMean, winsorized, winsorizedSS, d };
}

function reference(input: Input) {
    const x = summarize(input.x, input.trim);
    const y = summarize(input.y, input.trim);
    const t = (x.trimmedMean - y.trimmedMean) / Math.sqrt(x.d + y.d);
    const df = (x.d + y.d) ** 2 / (x.d ** 2 / (x.h - 1) + y.d ** 2 / (y.h - 1));
    return { x, y, t, df };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("YuenTest", () => {
    it("matches the independent trimmed-mean computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.x.length + input.y.length);
        const expected = reference(input);
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["t"])).toBeCloseTo(expected.t, 10);
        expect(Number(final?.meta["df"])).toBeCloseTo(expected.df, 10);
        expect(final?.meta["trimmedMeans"]).toEqual([
            expected.x.trimmedMean,
            expected.y.trimmedMean,
        ]);
    });

    it("reduces to Welch's test when nothing is trimmed", () => {
        const input: Input = {
            x: [1, 2, 3, 4, 5, 6],
            y: [2, 4, 4, 5, 7, 9],
            trim: 0,
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.x.length + input.y.length);
        const final = frames[frames.length - 1];
        const meanX = input.x.reduce((a, b) => a + b, 0) / input.x.length;
        const meanY = input.y.reduce((a, b) => a + b, 0) / input.y.length;
        const varX = input.x.reduce((s, v) => s + (v - meanX) ** 2, 0) / (input.x.length - 1);
        const varY = input.y.reduce((s, v) => s + (v - meanY) ** 2, 0) / (input.y.length - 1);
        const t = (meanX - meanY) / Math.sqrt(varX / input.x.length + varY / input.y.length);
        expect(Number(final?.meta["t"])).toBeCloseTo(t, 10);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
