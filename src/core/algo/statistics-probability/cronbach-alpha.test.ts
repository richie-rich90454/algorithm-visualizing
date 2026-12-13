/**
 * cronbach-alpha.test.ts - Independent alpha oracle, perfect-consistency
 * property, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cronbach-alpha";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[][];
}

/** Independent alpha computation from the covariance identity. */
function reference(input: Input): number {
    const n = input.data.length;
    const k = Math.min(...input.data.map((row) => row.length));
    let sumItemVariance = 0;
    for (let c = 0; c < k; c += 1) {
        let mean = 0;
        for (const row of input.data) mean += row[c] ?? 0;
        mean /= n;
        let variance = 0;
        for (const row of input.data) variance += ((row[c] ?? 0) - mean) ** 2;
        sumItemVariance += variance / n;
    }
    const totals = input.data.map((row) => row.slice(0, k).reduce((s, v) => s + v, 0));
    const totalMean = totals.reduce((s, v) => s + v, 0) / n;
    const totalVariance = totals.reduce((s, v) => s + (v - totalMean) ** 2, 0) / n;
    return k > 1 && totalVariance > 0 ? (k / (k - 1)) * (1 - sumItemVariance / totalVariance) : 0;
}

function checkFrames(frames: VisualFrame[], items: number): void {
    expect(frames.length).toBe(6);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(items + 3);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? 0);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("Cronbach's Alpha", () => {
    it("matches an independent computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, Math.min(...input.data.map((row) => row.length)));
        const expected = reference(input);
        expect(Number(frames[4]?.meta["alpha"])).toBeCloseTo(expected, 12);
        expect(Number(frames[5]?.meta["alpha"])).toBeCloseTo(expected, 12);
        expect(expected).toBeGreaterThan(0);
        expect(expected).toBeLessThanOrEqual(1);
    });

    it("equals one when every item is a copy of the same score", () => {
        const data = [[1, 1, 1, 1], [2, 2, 2, 2], [3, 3, 3, 3], [5, 5, 5, 5]];
        const frames = [...mod.run({ data })];
        expect(Number(frames[frames.length - 1]?.meta["alpha"])).toBeCloseTo(1, 12);
    });

    it("keeps the summary bars consistent with the reported statistics", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        const items = Number(last?.meta["items"]);
        const alpha = Number(last?.meta["alpha"]);
        const sum = Number(last?.meta["sumItemVariance"]);
        const total = Number(last?.meta["totalVariance"]);
        expect(alpha).toBeCloseTo((items / (items - 1)) * (1 - sum / total), 12);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta["alpha"]);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta["alpha"]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(6);
        expect(generator.next().done).toBe(true);
    });
});
