/**
 * quade-test.test.ts - Independent statistic, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./quade-test";
import type { VisualFrame } from "@/types";

/** Average ascending ranks, written independently with a sorted index list. */
function ranks(values: number[]): number[] {
    const sorted = values.map((value, index) => [value, index] as const).sort((a, b) => a[0] - b[0]);
    const result = new Array(values.length).fill(0) as number[];
    let position = 0;
    while (position < sorted.length) {
        let end = position;
        while (end + 1 < sorted.length && sorted[end + 1]![0] === sorted[position]![0]) end += 1;
        const average = (position + end) / 2 + 1;
        for (let p = position; p <= end; p += 1) result[sorted[p]![1]] = average;
        position = end + 1;
    }
    return result;
}

function reference(blocks: number[][]) {
    const b = blocks.length;
    const k = blocks[0]!.length;
    const mid = (k + 1) / 2;
    const rankMatrix = blocks.map((row) => ranks(row));
    const ranges = blocks.map((row) => Math.max(...row) - Math.min(...row));
    const weights = ranks(ranges);
    const sums = new Array(k).fill(0) as number[];
    let a = 0;
    for (let r = 0; r < b; r += 1) {
        for (let c = 0; c < k; c += 1) {
            const centered = rankMatrix[r]![c]! - mid;
            sums[c] = sums[c]! + weights[r]! * centered;
            a += weights[r]! ** 2 * centered * centered;
        }
    }
    const bPart = sums.reduce((total, value) => total + value * value, 0) / b;
    const f = ((b - 1) * bPart) / (a - bPart);
    return { f, df1: k - 1, df2: (k - 1) * (b - 1), sums };
}

function checkFrames(frames: VisualFrame[], blocks: number, treatments: number): void {
    expect(frames.length).toBe(blocks + 7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(blocks * treatments);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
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

describe("Quade Test", () => {
    it("matches an independent computation of the statistic", () => {
        const blocks = [[3, 1, 2], [4, 2, 6], [5, 8, 7], [2, 5, 9]];
        const frames = [...mod.run({ blocks })];
        checkFrames(frames, blocks.length, blocks[0]!.length);
        const expected = reference(blocks);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["f"])).toBeCloseTo(expected.f, 10);
        expect(Number(meta?.["df1"])).toBe(expected.df1);
        expect(Number(meta?.["df2"])).toBe(expected.df2);
        expect(meta?.["treatmentSums"]).toEqual(expected.sums);
    });

    it("gives identical results for tied and untied ranks when values are permuted within blocks", () => {
        const first = [...mod.run({ blocks: [[1, 2, 3], [4, 6, 5]] })];
        const second = [...mod.run({ blocks: [[3, 2, 1], [5, 6, 4]] })];
        const a = first[first.length - 1]?.meta;
        const b = second[second.length - 1]?.meta;
        expect(Number(a?.["f"])).toBeCloseTo(Number(b?.["f"]), 12);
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
        expect(count).toBe(11);
        expect(generator.next().done).toBe(true);
    });
});
