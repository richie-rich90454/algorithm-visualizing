/**
 * bead-sort.test.ts – Sorted-array oracle.
 */
import { describe, expect, it } from "vitest";
import mod from "./bead-sort";

function finalValues(input: unknown): number[] {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!.entities.map((e) => e.value as number);
}

describe("Bead Sort", () => {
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

    it("ends with the ascending order of its input", () => {
        const inputs = [
            [4, 1, 3, 2, 5],
            [5, 4, 3, 2, 1],
            [3, 1, 2],
        ];
        for (const input of inputs) {
            const expected = [...input].sort((a, b) => a - b);
            expect(finalValues(input)).toEqual(expected);
        }
    });

    it("sorts non-permutation inputs with duplicates and large values", () => {
        expect(finalValues([2, 2, 1, 4, 1])).toEqual([1, 1, 2, 2, 4]);
        expect(finalValues([7])).toEqual([7]);
    });

    it("preserves negative values instead of dropping them", () => {
        expect(finalValues([-2, 5, -7, 0])).toEqual([-7, -2, 0, 5]);
        expect(finalValues([-3])).toEqual([-3]);
    });
});
