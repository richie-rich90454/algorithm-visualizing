/**
 * kth-in-sorted-matrix-search.test.ts – Minimum viable test for Kth Smallest in Sorted Matrix.
 */

import { describe, expect, it } from "vitest";
import kthInSortedMatrixSearch from "./kth-in-sorted-matrix-search";

describe("KthInSortedMatrixSearch", () => {
    it("yields at least one frame", () => {
        const generator = kthInSortedMatrixSearch.run(kthInSortedMatrixSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = kthInSortedMatrixSearch.run(kthInSortedMatrixSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the k-th smallest from an independent sort", () => {
        const cases = [
            {
                matrix: [
                    [1, 5, 9],
                    [10, 11, 13],
                    [12, 13, 15],
                ],
                k: 5,
            },
            {
                matrix: [
                    [1, 3, 5],
                    [2, 4, 6],
                ],
                k: 4,
            },
            { matrix: [[7]], k: 1 },
            {
                matrix: [
                    [1, 2],
                    [2, 3],
                ],
                k: 99,
            },
        ];
        for (const input of cases) {
            const flat = input.matrix.flat().sort((a, b) => a - b);
            const k = Math.min(Math.max(1, input.k), flat.length);
            const frames = [...kthInSortedMatrixSearch.run(input)];
            expect(frames[frames.length - 1]?.meta.answer).toBe(flat[k - 1]);
        }
    });

    it("reports the value search as undecided when the step cap stops it", () => {
        const matrix = [
            [0, 1_000_000],
            [1_000_000, 2_000_000_000],
        ];
        const frames = [...kthInSortedMatrixSearch.run({ matrix, k: 4 })];
        const flat = matrix.flat().sort((a, b) => a - b);
        expect(frames.some((frame) => frame.meta.settled === false)).toBe(true);
        expect(frames[frames.length - 1]?.meta.answer).toBe(flat[3]);
    });
});
