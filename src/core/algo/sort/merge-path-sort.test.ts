/**
 * merge-path-sort.test.ts – Property tests for Merge Path Sort.
 */

import { describe, expect, it } from "vitest";
import mergePathSort from "./merge-path-sort";

const collect = (input: unknown) => [...mergePathSort.run(input)];

const finalValues = (frames: ReturnType<typeof collect>): number[] =>
    (frames[frames.length - 1]?.entities ?? []).map((entity) => Number(entity.label));

describe("Merge Path Sort", () => {
    it("yields a well-formed frame stream", () => {
        const frames = collect(mergePathSort.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(
                frame.entities.length,
            );
            frame.entities.forEach((entity) => {
                expect(entity.type).toBe("bar");
                expect(typeof entity.label).toBe("string");
            });
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(mergePathSort.pseudocode!.length);
            }
        });
    });

    it("sorts a variety of inputs like the reference sort", () => {
        const cases: unknown[] = [
            mergePathSort.defaultInput,
            [1],
            [2, 1],
            [5, 5, 5],
            [9, 8, 7, 6, 5, 4, 3, 2, 1],
            [1, 2, 3, 4, 5, 6, 7, 8, 9],
            [3, 1, 2, 1, 3],
            [-2, 4, 0, -2, 9],
            [8, 1, 7, 2, 6, 3, 5, 4, 0, 9, 11, 10],
        ];
        for (const input of cases) {
            const expected = [...(input as number[])].sort((a, b) => a - b);
            expect(finalValues(collect(input))).toEqual(expected);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mergePathSort.defaultInput);
        const second = collect(mergePathSort.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(finalValues(first)).toEqual(finalValues(second));
    });
});
