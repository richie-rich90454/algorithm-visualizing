/**
 * circle-sort.test.ts – Minimum viable test for Circle Sort.
 */
import { describe, expect, it } from "vitest";
import mod from "./circle-sort";
describe("Circle Sort", () => {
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
    it("sorts the array without a masking sort (independent oracle)", () => {
        for (const input of [mod.defaultInput, [5, 1, 4, 2, 3], [3, 3, 1], [2, 9, 4, 7, 0, 5]]) {
            const frames = [...mod.run(input)];
            const values = frames[frames.length - 1]!.entities.map((entity) =>
                Number(entity.value),
            );
            expect(values).toEqual([...(input as number[])].sort((a, b) => a - b));
        }
    });
});
