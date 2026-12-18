/**
 * american-flag-sort.test.ts – Minimum viable test for American Flag Sort.
 */
import { describe, expect, it } from "vitest";
import mod from "./american-flag-sort";
describe("American Flag Sort", () => {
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
    it("sorts the input, including negative values", () => {
        const input = [4, 1, 3, 1, 2, -1];
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!;
        expect(final.entities.map((entity) => entity.value)).toEqual(
            [...input].sort((a, b) => a - b),
        );
    });
});
