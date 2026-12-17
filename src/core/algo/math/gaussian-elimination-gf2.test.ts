/**
 * gaussian-elimination-gf2.test.ts – Minimum viable test for GF(2) elimination.
 */

import { describe, expect, it } from "vitest";
import gaussianEliminationGf2 from "./gaussian-elimination-gf2";

describe("GaussianEliminationGf2", () => {
    it("yields at least one frame", () => {
        const generator = gaussianEliminationGf2.run(gaussianEliminationGf2.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("preserves rank and stays consistent", () => {
        const rank = (rows: number[][]): number => {
            const m = rows.map((row) => [...row]);
            const cols = m[0]?.length ?? 0;
            let r = 0;
            for (let c = 0; c < cols && r < m.length; c += 1) {
                let pivot = -1;
                for (let i = r; i < m.length; i += 1) {
                    if (m[i]?.[c]) {
                        pivot = i;
                        break;
                    }
                }
                if (pivot < 0) continue;
                [m[r], m[pivot]] = [m[pivot]!, m[r]!];
                for (let i = 0; i < m.length; i += 1) {
                    if (i !== r && m[i]?.[c]) {
                        for (let j = c; j < cols; j += 1) m[i]![j] ^= m[r]![j]!;
                    }
                }
                r += 1;
            }
            return r;
        };
        const { matrix, b } = gaussianEliminationGf2.defaultInput as {
            matrix: number[][];
            b: number[];
        };
        const frames = [...gaussianEliminationGf2.run(gaussianEliminationGf2.defaultInput)];
        const final: number[][] = [];
        for (const entity of frames.at(-1)?.entities ?? []) {
            const row = Number(entity.metadata["row"]);
            const col = Number(entity.metadata["col"]);
            (final[row] ??= [])[col] = Number(entity.value);
        }
        const augmented = matrix.map((row, i) => [...row, b[i] ?? 0]);
        const coefficientRank = rank(matrix);
        const augmentedRank = rank(augmented);
        const finalCoefficientRank = rank(final.map((row) => row.slice(0, matrix[0]!.length)));
        expect(finalCoefficientRank).toBe(coefficientRank);
        expect(augmentedRank).toBe(coefficientRank);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = gaussianEliminationGf2.run(gaussianEliminationGf2.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
