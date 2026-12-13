/**
 * maximum-average-segment.test.ts - Brute-force segment oracle, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-average-segment";

function brute(values: number[], k: number): number {
    let best = Number.NEGATIVE_INFINITY;
    for (let start = 0; start < values.length; start += 1) {
        let sum = 0;
        for (let end = start; end < values.length; end += 1) {
            sum += values[end] ?? 0;
            const length = end - start + 1;
            if (length >= k) {
                best = Math.max(best, sum / length);
            }
        }
    }
    return best;
}

function answerOf(input: unknown): number {
    const frames = [...mod.run(input)];
    const last = frames[frames.length - 1];
    return Number(last?.meta["answer"]);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("MaximumAverageSegment", () => {
    it("matches brute force on the default input", () => {
        const input = mod.defaultInput as { values: number[]; minLength: number };
        expect(answerOf(mod.defaultInput)).toBeCloseTo(brute(input.values, input.minLength), 9);
        expect(brute(input.values, input.minLength)).toBeCloseTo(12.75, 12);
    });

    it("matches brute force on edge cases", () => {
        const cases: Array<{ values: number[]; minLength: number }> = [
            { values: [-5, -2, -9, -1], minLength: 2 },
            { values: [3, 1, 4, 1, 5, 9, 2, 6], minLength: 1 },
            { values: [3, 1, 4, 1, 5], minLength: 5 },
            { values: [7, 7, 7, 7], minLength: 3 },
            { values: [10, -10, 10, -10, 10], minLength: 2 },
        ];
        for (const testCase of cases) {
            expect(answerOf(testCase)).toBeCloseTo(brute(testCase.values, testCase.minLength), 9);
        }
    });

    it("emits well-formed deterministic frames and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("survives malformed input", () => {
        const frames = [...mod.run({ values: [], minLength: 0 })];
        expect(frames.length).toBeGreaterThan(0);
    });
});
