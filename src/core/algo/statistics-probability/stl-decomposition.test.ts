/**
 * stl-decomposition.test.ts - Ground-truth component recovery, exact additive
 * reconstruction, seasonal centering, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./stl-decomposition";
import type { VisualFrame } from "@/types";

function pearson(a: number[], b: number[]): number {
    const n = a.length;
    const meanA = a.reduce((s, v) => s + v, 0) / n;
    const meanB = b.reduce((s, v) => s + v, 0) / n;
    let num = 0;
    let da = 0;
    let db = 0;
    for (let i = 0; i < n; i += 1) {
        const x = a[i]! - meanA;
        const y = b[i]! - meanB;
        num += x * y;
        da += x * x;
        db += y * y;
    }
    return num / Math.sqrt(da * db);
}

function checkFrames(frames: VisualFrame[]): void {
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(6);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("STL decomposition", () => {
    it("reconstructs the series exactly and centers the seasonal pattern", () => {
        const input = mod.defaultInput as { series: number[]; period: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames.at(-1)!;
        const series = final.meta["series"] as number[];
        const trend = final.meta["trend"] as number[];
        const seasonal = final.meta["seasonal"] as number[];
        const residual = final.meta["residual"] as number[];
        series.forEach((value, i) => {
            expect(trend[i]! + seasonal[i]! + residual[i]!).toBeCloseTo(value, 10);
        });
        const pattern = final.meta["pattern"] as number[];
        expect(pattern.length).toBe(input.period);
        expect(pattern.reduce((sum, value) => sum + value, 0)).toBeCloseTo(0, 10);
    });

    it("recovers the generating trend and seasonal shape", () => {
        const input = mod.defaultInput as { series: number[]; period: number };
        const frames = [...mod.run(input)];
        const final = frames.at(-1)!;
        const trend = final.meta["trend"] as number[];
        const pattern = final.meta["pattern"] as number[];
        const n = input.series.length;
        const trueTrend = Array.from({ length: n }, (_v, i) => 10 + 0.5 * i);
        const trueSeasonal = Array.from({ length: input.period },
            (_v, phase) => 2 * Math.sin((2 * Math.PI * phase) / input.period));
        expect(pearson(trend, trueTrend)).toBeGreaterThan(0.99);
        expect(pearson(pattern, trueSeasonal)).toBeGreaterThan(0.95);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
