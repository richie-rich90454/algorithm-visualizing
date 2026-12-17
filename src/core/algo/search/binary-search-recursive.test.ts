/**
 * binary-search-recursive.test.ts – Minimum viable test for Binary Search.
 */

import { describe, expect, it } from "vitest";
import binarySearchRecursive from "./binary-search-recursive";

describe("BinarySearchRecursive", () => {
    it("yields at least one frame", () => {
        const generator = binarySearchRecursive.run(binarySearchRecursive.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = binarySearchRecursive.run(binarySearchRecursive.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a linear scan on present and absent targets", () => {
        const cases: Array<[number[], number]> = [
            [[1, 3, 5, 7, 9, 11, 13, 15], 11],
            [[1, 3, 5, 7, 9, 11, 13, 15], 1],
            [[1, 3, 5, 7, 9, 11, 13, 15], 15],
            [[1, 3, 5, 7, 9, 11, 13, 15], 8],
            [[], 1],
            [[2], 2],
        ];
        for (const [array, target] of cases) {
            const frames = [...binarySearchRecursive.run({ array, target })];
            const reported =
                frames.find((frame) => typeof frame.meta.foundIndex === "number")?.meta
                    .foundIndex ?? -1;
            expect(reported, `${array} / ${target}`).toBe(array.indexOf(target));
        }
    });
});
