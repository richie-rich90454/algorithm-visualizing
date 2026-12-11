/**
 * sample-entropy.test.ts - Independent slice-based oracle, constant-series
 * property, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sample-entropy";
import type { VisualFrame } from "@/types";

function sampleEntropy(series: number[], m: number, r: number): number {
    const starts = series.length - m;
    const count = (length: number): number => {
        let total = 0;
        for (let i = 0; i < starts; i += 1) {
            for (let j = i + 1; j < starts; j += 1) {
                let close = true;
                for (let k = 0; k < length; k += 1) {
                    if (Math.abs((series[i + k] ?? 0) - (series[j + k] ?? 0)) >= r) {
                        close = false;
                        break;
                    }
                }
                if (close) {
                    total += 1;
                }
            }
        }
        return total;
    };
    const b = count(m);
    const a = count(m + 1);
    return a > 0 && b > 0 ? -Math.log(a / b) : 0;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("SampleEntropy", () => {
    it("matches an independent pairwise oracle", () => {
        const cases: Array<{ series: number[]; m: number; r: number }> = [
            { series: (mod.defaultInput as { series: number[] }).series, m: 2, r: 0.5 },
            { series: [0.1, 0.2, 0.15, 0.9, 0.1, 0.2, 0.15, 0.9, 0.1, 0.2, 0.15, 0.9], m: 2, r: 0.1 },
            { series: [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3], m: 1, r: 1 },
        ];
        for (const { series, m, r } of cases) {
            const frames = [...mod.run({ series, m, r })];
            checkFrames(frames, series.length);
            const value = Number(frames[frames.length - 1]?.meta["sampleEntropy"]);
            expect(value).toBeCloseTo(sampleEntropy(series, m, r), 6);
        }
    });

    it("gives zero for a constant series", () => {
        const series = new Array<number>(16).fill(2.5);
        const final = [...mod.run({ series, m: 2, r: 0.5 })].at(-1);
        expect(Number(final?.meta["sampleEntropy"])).toBeCloseTo(0, 12);
    });

    it("is nonnegative for the default series", () => {
        const final = [...mod.run(mod.defaultInput)].at(-1);
        expect(Number(final?.meta["sampleEntropy"])).toBeGreaterThanOrEqual(0);
        expect(Number(final?.meta["B"])).toBeGreaterThan(0);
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
