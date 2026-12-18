/**
 * two-pointer-pair-sum-search.test.ts – Minimum viable test for Two-Pointer Pair Sum Search.
 */

import { describe, expect, it } from "vitest";
import twoPointerPairSumSearch from "./two-pointer-pair-sum-search";

describe("TwoPointerPairSumSearch", () => {
    it("yields at least one frame", () => {
        const generator = twoPointerPairSumSearch.run(twoPointerPairSumSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("reports a pair exactly when one exists, matching brute force", () => {
        const cases: Array<[number[], number]> = [
            [[1, 2, 3, 4, 5, 11], 15],
            [[1, 2], 3],
            [[1, 2], 4],
            [[2, 2, 4], 4],
            [[], 5],
            [[5], 10],
            [[-3, -1, 0, 4], 1],
        ];
        for (const [array, target] of cases) {
            const frames = [...twoPointerPairSumSearch.run({ array, target })];
            const last = frames[frames.length - 1]!;
            let expected: [number, number] | null = null;
            for (let i = 0; i < array.length && expected === null; i += 1) {
                for (let j = i + 1; j < array.length; j += 1) {
                    if ((array[i] as number) + (array[j] as number) === target) {
                        expected = [i, j];
                        break;
                    }
                }
            }
            expect(last.meta.pair ?? null, JSON.stringify({ array, target })).toEqual(expected);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = twoPointerPairSumSearch.run(twoPointerPairSumSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
