/**
 * shear-sort.test.ts – Minimum viable test for Shear Sort.
 */
import { describe, expect, it } from "vitest";
import mod, { shearSortMesh } from "./shear-sort";

describe("Shear Sort", () => {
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
    it("snake read is sorted for many shapes (independent Array.sort oracle)", () => {
        const cases: number[][] = [
            [7, 3, 5, 1, 6, 2, 4, 8],
            [3, 1, 2],
            [5, 4, 3, 2, 1],
            Array.from({ length: 15 }, (_, i) => (i * 7) % 15),
            Array.from({ length: 17 }, (_, i) => (i * 5) % 11),
            [9, 9, 1, 1, 5],
        ];
        for (const input of cases) {
            const { sorted } = shearSortMesh(input);
            expect(sorted).toEqual([...input].sort((a, b) => a - b));
        }
    });
});
