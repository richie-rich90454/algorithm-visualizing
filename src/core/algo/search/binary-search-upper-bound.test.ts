/**
 * binary-search-upper-bound.test.ts – Minimum viable test for Upper Bound.
 */

import { describe, expect, it } from "vitest";
import binarySearchUpperBound from "./binary-search-upper-bound";

describe("BinarySearchUpperBound", () => {
    it("yields at least one frame", () => {
        const generator = binarySearchUpperBound.run(binarySearchUpperBound.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = binarySearchUpperBound.run(binarySearchUpperBound.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a naive upper-bound scan", () => {
        const cases: Array<[number[], number]> = [
            [[1, 3, 3, 3, 5, 7, 9, 11], 3],
            [[1, 3, 3, 3, 5, 7, 9, 11], 4],
            [[1, 3, 3, 3, 5, 7, 9, 11], 0],
            [[1, 3, 3, 3, 5, 7, 9, 11], 12],
            [[], 5],
            [[2, 2], 2],
        ];
        for (const [array, target] of cases) {
            const frames = [...binarySearchUpperBound.run({ array, target })];
            const expected = array.filter((value) => value <= target).length;
            expect(frames[frames.length - 1]?.meta.answer, `${array} / ${target}`).toBe(expected);
        }
    });
});
