/**
 * cube-sort.test.ts – Minimum viable test for Cube Sort.
 */
import { describe, expect, it } from "vitest";
import mod, { bitonicPasses } from "./cube-sort";

describe("Cube Sort", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("sorts arrays of many lengths and preserves the multiset in every pass", () => {
        const cases: number[][] = [
            [5, 2, 7, 1, 6, 3, 8, 4],
            [1],
            [2, 1],
            [9, 8, 7, 6, 5, 4, 3, 2, 1],
            [4, 4, 2, 2, 9, 0, 3],
            [10, -1, 3, 3, 7],
        ];
        for (const input of cases) {
            const { passes, sorted } = bitonicPasses(input);
            expect(sorted).toEqual([...input].sort((a, b) => a - b));
            for (const pass of passes) {
                expect(pass.cube.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)).toEqual(
                    [...input].sort((a, b) => a - b),
                );
            }
        }
    });
});
