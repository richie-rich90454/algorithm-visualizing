/**
 * binary-search-iterative.test.ts – indexOf oracle and comparison bound.
 */

import { describe, expect, it } from "vitest";
import binarySearchIterative from "./binary-search-iterative";

function frames(input: unknown) {
    return [...binarySearchIterative.run(input)];
}

function foundIndex(input: unknown): number | undefined {
    const list = frames(input);
    return list[list.length - 1]?.meta.foundIndex as number | undefined;
}

describe("BinarySearchIterative", () => {
    it("yields at least one frame", () => {
        const generator = binarySearchIterative.run(binarySearchIterative.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = binarySearchIterative.run(binarySearchIterative.defaultInput);
        let count = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("agrees with indexOf for hits and misses", () => {
        const array = [1, 3, 5, 7, 9, 11, 13, 15];
        for (const target of [1, 5, 7, 15, 0, 8, 16, -3]) {
            const expected = array.indexOf(target);
            expect(foundIndex({ array, target })).toBe(expected === -1 ? undefined : expected);
        }
    });

    it("uses at most ceil(log2(n)) + 1 comparisons", () => {
        const array = Array.from({ length: 64 }, (_, i) => i * 2);
        for (const target of [0, 62, 126, 63, -1, 999]) {
            const list = frames({ array, target });
            const comparisons = list[list.length - 1]!.meta.comparisons as number;
            expect(comparisons).toBeLessThanOrEqual(Math.ceil(Math.log2(array.length)) + 1);
        }
    });
});
