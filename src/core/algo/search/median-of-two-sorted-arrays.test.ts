/**
 * median-of-two-sorted-arrays.test.ts – Minimum viable test for Median of Two Sorted Arrays.
 */

import { describe, expect, it } from "vitest";
import medianOfTwoSortedArrays from "./median-of-two-sorted-arrays";

describe("MedianOfTwoSortedArrays", () => {
    it("yields at least one frame", () => {
        const generator = medianOfTwoSortedArrays.run(medianOfTwoSortedArrays.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = medianOfTwoSortedArrays.run(medianOfTwoSortedArrays.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the median of the merged arrays", () => {
        const cases = [
            { a: [1, 2, 3, 4], b: [5, 6, 7, 8] },
            { a: [1, 3], b: [2] },
            { a: [], b: [7] },
            { a: [1, 2, 3, 4, 5, 6, 7, 8], b: [9, 10, 11, 12, 13, 14, 15, 16] },
        ];
        for (const input of cases) {
            const merged = [...input.a, ...input.b].sort((x, y) => x - y);
            const half = merged.length / 2;
            const expected =
                merged.length % 2 === 1
                    ? (merged[Math.floor(half)] as number)
                    : ((merged[half - 1] as number) + (merged[half] as number)) / 2;
            const frames = [...medianOfTwoSortedArrays.run(input)];
            expect(frames[frames.length - 1]?.meta.median).toBe(expected);
        }
    });

    it("never claims a locked partition when the step cap stopped the search", () => {
        const a = Array.from({ length: 8 }, (_, i) => 100 + i * 10);
        const b = Array.from({ length: 64 }, (_, i) => i);
        const last = [...medianOfTwoSortedArrays.run({ a, b })].at(-1)!;
        expect(last.description.includes("Partition locked")).toBe(last.meta.locked === true);
        if (!last.meta.locked) expect(last.description).toContain("did not settle");
    });
});
