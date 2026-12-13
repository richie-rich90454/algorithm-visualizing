/**
 * minimum-absolute-difference.test.ts - Correctness and frame-contract tests.
 *
 * The oracle is an independent computation: sort a copy, take the smallest
 * adjacent difference, and gather every adjacent pair that ties it.
 */

import { describe, expect, it } from "vitest";
import minimumAbsoluteDifference from "./minimum-absolute-difference";

function collect(input: unknown) {
    return [...minimumAbsoluteDifference.run(input)];
}

/** Independent oracle for the minimum absolute difference and its pairs. */
function oracle(values: number[]): { minDiff: number; pairs: number[][] } {
    if (values.length < 2) return { minDiff: 0, pairs: [] };
    const sorted = [...values].sort((a, b) => a - b);
    let minDiff = Number.POSITIVE_INFINITY;
    for (let i = 0; i + 1 < sorted.length; i += 1) {
        minDiff = Math.min(minDiff, (sorted[i + 1] as number) - (sorted[i] as number));
    }
    const pairs: number[][] = [];
    for (let i = 0; i + 1 < sorted.length; i += 1) {
        const left = sorted[i] as number;
        const right = sorted[i + 1] as number;
        if (right - left === minDiff) pairs.push([left, right]);
    }
    return { minDiff, pairs };
}

describe("Minimum Absolute Difference", () => {
    it("matches the independent oracle on the default input", () => {
        const frames = collect(minimumAbsoluteDifference.defaultInput);
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        const expected = oracle(minimumAbsoluteDifference.defaultInput as number[]);
        expect(last.meta.minDiff).toBe(expected.minDiff);
        expect(last.meta.pairCount).toBe(expected.pairs.length);
        const flat = (last.meta.pairs as number[] | undefined) ?? [];
        const recorded = expected.pairs.flat();
        expect([...flat].sort((a, b) => a - b)).toEqual([...recorded].sort((a, b) => a - b));
    });

    it("matches the oracle on additional inputs, including duplicates", () => {
        for (const input of [
            [5, 1],
            [3, 3, 3],
            [10, 2, 8, 6],
            [-4, -1, -7],
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            if (!last) throw new Error("no frames");
            const expected = oracle(input);
            expect(last.meta.minDiff).toBe(expected.minDiff);
            expect(last.meta.pairCount).toBe(expected.pairs.length);
        }
    });

    it("emits well-formed frames with sequential steps and in-range code lines", () => {
        const frames = collect(minimumAbsoluteDifference.defaultInput);
        const lineCount = minimumAbsoluteDifference.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toEqual([]);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(
            collect(minimumAbsoluteDifference.defaultInput).map((f) => f.codeLineNumber),
        );
        const lineCount = minimumAbsoluteDifference.pseudocode?.length ?? 0;
        expect([...used].sort((a, b) => Number(a) - Number(b))).toEqual(
            Array.from({ length: lineCount }, (_, index) => index),
        );
    });

    it("is deterministic across repeated runs", () => {
        const first = JSON.stringify(collect(minimumAbsoluteDifference.defaultInput));
        const second = JSON.stringify(collect(minimumAbsoluteDifference.defaultInput));
        expect(second).toBe(first);
    });

    it("terminates cleanly", () => {
        let count = 0;
        for (const _frame of minimumAbsoluteDifference.run(
            minimumAbsoluteDifference.defaultInput,
        )) {
            count += 1;
            expect(count).toBeLessThan(5000);
        }
        expect(count).toBeGreaterThan(0);
    });

    it("handles empty and single-element inputs", () => {
        const empty = collect([]);
        expect(empty[empty.length - 1]?.meta.pairCount).toBe(0);
        const single = collect([7]);
        expect(single[single.length - 1]?.meta.minDiff).toBe(0);
    });
});
