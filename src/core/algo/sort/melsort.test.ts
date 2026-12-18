/**
 * melsort.test.ts – Property tests for Melsort.
 */

import { describe, expect, it } from "vitest";
import melsort from "./melsort";

const collect = (input: unknown) => [...melsort.run(input)];

const finalValues = (frames: ReturnType<typeof collect>): number[] =>
    (frames[frames.length - 1]?.entities ?? []).map((entity) => Number(entity.label));

describe("Melsort", () => {
    it("yields a well-formed frame stream", () => {
        const frames = collect(melsort.defaultInput);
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
                expect(frame.codeLineNumber).toBeLessThan(melsort.pseudocode!.length);
            }
        });
    });

    it("sorts a variety of inputs like the reference sort", () => {
        const cases: unknown[] = [
            melsort.defaultInput,
            [1],
            [2, 1],
            [5, 5, 5],
            [3, 1, 2, 1, 3],
            [-2, 4, 0, -2, 9],
            [10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
        ];
        for (const input of cases) {
            const expected = [...(input as number[])].sort((a, b) => a - b);
            expect(finalValues(collect(input))).toEqual(expected);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(melsort.defaultInput);
        const second = collect(melsort.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(finalValues(first)).toEqual(finalValues(second));
    });
});
