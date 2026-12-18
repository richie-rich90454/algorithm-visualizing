/**
 * bareiss-fraction-free.test.ts – Minimum viable test for Bareiss.
 */

import { describe, expect, it } from "vitest";
import bareissFractionFree from "./bareiss-fraction-free";
import type { VisualFrame } from "@/types";

/** Independent determinant oracle: the Leibniz formula over all permutations. */
function leibnizDet(matrix: number[][]): number {
    const n = matrix.length;
    const permute = (indices: number[]): number[][] => {
        if (indices.length <= 1) return [indices];
        return indices.flatMap((first, i) =>
            permute([...indices.slice(0, i), ...indices.slice(i + 1)]).map((rest) => [
                first,
                ...rest,
            ]),
        );
    };
    let det = 0;
    for (const perm of permute([...Array(n).keys()])) {
        let inversions = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                if (perm[i]! > perm[j]!) inversions += 1;
            }
        }
        const product = perm.reduce((acc, col, row) => acc * (matrix[row]?.[col] ?? 0), 1);
        det += (inversions % 2 === 0 ? 1 : -1) * product;
    }
    return det;
}

function finalDet(matrix: number[][]): number {
    const frames = [...bareissFractionFree.run({ matrix })];
    return (frames[frames.length - 1] as VisualFrame).meta["determinant"] as number;
}

describe("BareissFractionFree", () => {
    it("yields at least one frame", () => {
        const generator = bareissFractionFree.run(bareissFractionFree.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = bareissFractionFree.run(bareissFractionFree.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the Leibniz determinant, including zero pivots and singular matrices", () => {
        const cases = [
            [[5]],
            [
                [2, 1, 1],
                [1, 3, 2],
                [1, 0, 0],
            ],
            [
                [0, 1],
                [1, 0],
            ],
            [
                [0, 1],
                [1, 1],
            ],
            [
                [0, 2, 1],
                [3, 0, 4],
                [5, 6, 0],
            ],
            [
                [0, 0],
                [0, 5],
            ],
            [
                [1, 2],
                [2, 4],
            ],
            [
                [1, 2, 3],
                [4, 5, 6],
                [7, 8, 9],
            ],
        ];
        for (const matrix of cases) {
            expect(finalDet(matrix)).toBe(leibnizDet(matrix));
        }
    });
});
