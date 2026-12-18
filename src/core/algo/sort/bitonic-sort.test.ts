/**
 * bitonic-sort.test.ts – Minimum viable test for Bitonic Sort.
 */
import { describe, expect, it } from "vitest";
import mod from "./bitonic-sort";
describe("Bitonic Sort", () => {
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
    it("sorts power-of-two and arbitrary lengths without losing values", () => {
        for (const input of [[6, 3, 7, 1, 5, 2, 8, 4], [5, 1, 3], [9, 2], [7]]) {
            const frames = [...mod.run(input)];
            const last = frames[frames.length - 1]!;
            const values = last.entities.map((e) => e.value as number);
            expect(values).toEqual([...input].sort((a, b) => a - b));
            expect([...values].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
        }
    });
});
