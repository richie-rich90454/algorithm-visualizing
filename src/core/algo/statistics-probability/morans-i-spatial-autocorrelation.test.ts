/**
 * morans-i-spatial-autocorrelation.test.ts - Direct formula oracle, p-value, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./morans-i-spatial-autocorrelation";
import type { VisualFrame } from "@/types";

function neighbors(index: number, rows: number, cols: number): number[] {
    const row = Math.floor(index / cols);
    const col = index % cols;
    const result: number[] = [];
    if (row > 0) result.push(index - cols);
    if (row < rows - 1) result.push(index + cols);
    if (col > 0) result.push(index - 1);
    if (col < cols - 1) result.push(index + 1);
    return result;
}

function direct(values: number[]): { statistic: number; lags: number[] } {
    const n = values.length;
    const mean = values.reduce((sum, value) => sum + value, 0) / n;
    const centered = values.map((value) => value - mean);
    const lags = centered.map((_value, index) => {
        const adjacent = neighbors(index, Math.ceil(n / Math.sqrt(n)), Math.floor(Math.sqrt(n)));
        const sum = adjacent.reduce((acc, neighbor) => acc + (centered[neighbor] ?? 0), 0);
        return adjacent.length > 0 ? sum / adjacent.length : 0;
    });
    let cross = 0;
    let variance = 0;
    for (let index = 0; index < n; index += 1) {
        cross += (centered[index] ?? 0) * (lags[index] ?? 0);
        variance += (centered[index] ?? 0) ** 2;
    }
    return { statistic: cross / variance, lags };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Moran's I Spatial Autocorrelation", () => {
    it("matches a direct double-loop computation of the statistic and lags", () => {
        const input = mod.defaultInput as { values: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = direct(input.values);
        const observedFrame = frames.find((frame) => frame.codeLineNumber === 3);
        expect(observedFrame).toBeDefined();
        expect(Number(observedFrame?.meta["I"])).toBeCloseTo(expected.statistic, 12);
        const lags = observedFrame?.meta["lags"] as number[];
        lags.forEach((lag, index) => {
            expect(lag).toBeCloseTo(expected.lags[index] ?? 0, 12);
        });
    });

    it("derives the reported p-value from the recorded permutation statistics", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const observed = Number(final?.["I"]);
        const expected = Number(final?.["expected"]);
        const permIs = final?.["permIs"] as number[];
        expect(permIs.length).toBeGreaterThan(0);
        const extreme = permIs.filter(
            (value) => Math.abs(value - expected) >= Math.abs(observed - expected),
        ).length;
        expect(Number(final?.["pValue"])).toBeCloseTo((extreme + 1) / (permIs.length + 1), 12);
    });

    it("has the analytic expectation for a random arrangement", () => {
        const input = mod.defaultInput as { values: number[] };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["expected"])).toBeCloseTo(-1 / (input.values.length - 1), 12);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
