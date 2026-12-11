/**
 * hurst-exponent.test.ts - Independent overlapping-window R/S oracle, scaling
 * properties, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hurst-exponent";
import type { VisualFrame } from "@/types";

function mean(values: number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

function rescaledRange(series: number[], size: number): number {
    const ratios: number[] = [];
    const stride = Math.max(1, Math.floor(size / 2));
    for (let start = 0; start + size <= series.length; start += stride) {
        const segment = series.slice(start, start + size);
        const average = mean(segment);
        let running = 0;
        let low = 0;
        let high = 0;
        for (const value of segment) {
            running += value - average;
            low = Math.min(low, running);
            high = Math.max(high, running);
        }
        const sd = Math.sqrt(mean(segment.map((value) => (value - average) ** 2)));
        if (sd > 0) {
            ratios.push((high - low) / sd);
        }
    }
    return mean(ratios);
}

function referenceH(series: number[]): number {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let size = 8; size * 2 <= series.length; size *= 2) {
        xs.push(Math.log(size));
        ys.push(Math.log(rescaledRange(series, size)));
    }
    const mx = mean(xs);
    const my = mean(ys);
    let sxx = 0;
    let sxy = 0;
    for (let index = 0; index < xs.length; index += 1) {
        sxx += ((xs[index] ?? 0) - mx) ** 2;
        sxy += ((xs[index] ?? 0) - mx) * ((ys[index] ?? 0) - my);
    }
    return sxx > 0 ? sxy / sxx : 0;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("HurstExponent", () => {
    it("agrees with an independent overlapping-window estimate", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const h = Number(frames[frames.length - 1]?.meta["H"]);
        expect(Number.isFinite(h)).toBe(true);
        expect(h).toBeGreaterThan(0);
        expect(h).toBeLessThan(1);
        const series = frames[0]?.meta["series"] as number[];
        const reference = referenceH(series);
        expect(Math.abs(h - reference)).toBeLessThan(0.05);
    });

    it("separates a trending ramp from mean-reverting noise", () => {
        const ramp = Array.from({ length: 128 }, (_value, index) => index);
        const alternating = Array.from({ length: 128 }, (_value, index) => (index % 2 === 0 ? 1 : -1));
        const rampH = Number([...mod.run({ series: ramp })].at(-1)?.meta["H"]);
        const alternatingH = Number([...mod.run({ series: alternating })].at(-1)?.meta["H"]);
        expect(rampH).toBeGreaterThan(0.5);
        expect(alternatingH).toBeLessThan(rampH);
    });

    it("is deterministic across runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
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
