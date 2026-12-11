/**
 * median-heap.test.ts – Median Heap tests.
 *
 * The oracle is a plain sorted array: after every insertion the median is read
 * straight from the sorted copy, independent of the two-heap implementation.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./median-heap";

const input = mod.defaultInput as { values: number[] };

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("Median Heap", () => {
    it("reports the running median that a sorted array gives", () => {
        const frames = drain();
        const reported = frames
            .filter((frame) => frame.codeLineNumber === 5)
            .map((frame) => Number(frame.meta.median));
        const sorted: number[] = [];
        const expected: number[] = [];
        for (const value of input.values) {
            sorted.push(value);
            sorted.sort((a, b) => a - b);
            const n = sorted.length;
            expected.push(
                n % 2 === 1 ? (sorted[(n - 1) / 2] ?? 0) : ((sorted[n / 2 - 1] ?? 0) + (sorted[n / 2] ?? 0)) / 2,
            );
        }
        expect(reported).toEqual(expected);
    });

    it("stores every value across the two halves", () => {
        const frames = drain();
        const last = frames[frames.length - 1];
        expect(last).toBeDefined();
        expect(Number(last?.meta.lowerSize) + Number(last?.meta.upperSize)).toBe(input.values.length);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
            for (const entity of frame.entities) {
                expect(entity.id.length).toBeGreaterThan(0);
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.x).toBe("number");
                expect(typeof entity.y).toBe("number");
                expect(typeof entity.width).toBe("number");
                expect(typeof entity.height).toBe("number");
            }
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });

    it("terminates after a finite number of frames", () => {
        const generator = mod.run(mod.defaultInput);
        let steps = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(steps);
            steps += 1;
        }
        expect(steps).toBeGreaterThan(0);
    });
});
