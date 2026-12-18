/**
 * binary-search-lower-bound.test.ts – Minimum viable test for Lower Bound.
 */

import { describe, expect, it } from "vitest";
import binarySearchLowerBound from "./binary-search-lower-bound";

describe("BinarySearchLowerBound", () => {
    it("yields at least one frame", () => {
        const generator = binarySearchLowerBound.run(binarySearchLowerBound.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = binarySearchLowerBound.run(binarySearchLowerBound.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a naive lower-bound scan", () => {
        const cases: Array<[number[], number]> = [
            [[1, 3, 3, 3, 5, 7, 9, 11], 3],
            [[1, 3, 3, 3, 5, 7, 9, 11], 4],
            [[1, 3, 3, 3, 5, 7, 9, 11], 0],
            [[1, 3, 3, 3, 5, 7, 9, 11], 12],
            [[], 5],
            [[2, 2], 2],
        ];
        for (const [array, target] of cases) {
            const frames = [...binarySearchLowerBound.run({ array, target })];
            const expected = array.filter((value) => value < target).length;
            expect(frames[frames.length - 1]?.meta.answer, `${array} / ${target}`).toBe(expected);
        }
    });
});
