/**
 * external-distribution-sort.test.ts – Property tests for External Distribution Sort.
 */

import { describe, expect, it } from "vitest";
import externalDistributionSort from "./external-distribution-sort";

const collect = (input: unknown) => [...externalDistributionSort.run(input)];

const finalValues = (frames: ReturnType<typeof collect>): number[] =>
    (frames[frames.length - 1]?.entities ?? []).map((entity) => Number(entity.label));

describe("External Distribution Sort", () => {
    it("yields a well-formed frame stream", () => {
        const frames = collect(externalDistributionSort.defaultInput);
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
                expect(frame.codeLineNumber).toBeLessThan(
                    externalDistributionSort.pseudocode!.length,
                );
            }
        });
    });

    it("sorts a variety of non-negative integer inputs like the reference sort", () => {
        const cases: unknown[] = [
            externalDistributionSort.defaultInput,
            [0],
            [1, 0],
            [5, 5, 5],
            [100, 10, 1],
            [9, 1, 22, 3, 9],
            [170, 45, 75, 90, 802, 24, 2, 66],
        ];
        for (const input of cases) {
            const expected = [...(input as number[])].sort((a, b) => a - b);
            expect(finalValues(collect(input))).toEqual(expected);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(externalDistributionSort.defaultInput);
        const second = collect(externalDistributionSort.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(finalValues(first)).toEqual(finalValues(second));
    });
});
