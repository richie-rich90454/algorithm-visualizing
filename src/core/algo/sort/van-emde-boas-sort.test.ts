/**
 * van-emde-boas-sort.test.ts – Property tests for Van Emde Boas Sort.
 */

import { describe, expect, it } from "vitest";
import vanEmdeBoasSort from "./van-emde-boas-sort";

const collect = (input: unknown) => [...vanEmdeBoasSort.run(input)];

const finalValues = (frames: ReturnType<typeof collect>): number[] =>
    (frames[frames.length - 1]?.entities ?? []).map((entity) => Number(entity.label));

describe("Van Emde Boas Sort", () => {
    it("yields a well-formed frame stream", () => {
        const frames = collect(vanEmdeBoasSort.defaultInput);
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
                expect(frame.codeLineNumber).toBeLessThan(vanEmdeBoasSort.pseudocode!.length);
            }
        });
    });

    it("sorts a variety of inputs like the reference sort", () => {
        const cases: unknown[] = [
            vanEmdeBoasSort.defaultInput,
            [1],
            [2, 1],
            [5, 5, 5],
            [9, 8, 7, 6, 5, 4, 3, 2, 1],
            [1, 2, 3, 4, 5, 6, 7, 8, 9],
            [3, 1, 2, 1, 3],
            [-2, 4, 0, -2, 9],
            [1000, 1, 500, 1, 42],
        ];
        for (const input of cases) {
            const expected = [...(input as number[])].sort((a, b) => a - b);
            expect(finalValues(collect(input))).toEqual(expected);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(vanEmdeBoasSort.defaultInput);
        const second = collect(vanEmdeBoasSort.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(finalValues(first)).toEqual(finalValues(second));
    });
});
