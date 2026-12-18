/**
 * wiggle-sort.test.ts – Minimum viable test for Wiggle Sort.
 */
import { describe, expect, it } from "vitest";
import mod from "./wiggle-sort";
describe("Wiggle Sort", () => {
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
    it("produces a wiggle arrangement (independent oracle)", () => {
        for (const input of [mod.defaultInput, [5, 1, 4, 2, 3], [2, 2, 1, 1, 0, 9]]) {
            const frames = [...mod.run(input)];
            const values = frames[frames.length - 1]!.entities.map((entity) =>
                Number(entity.value),
            );
            expect([...values].sort((a, b) => a - b)).toEqual(
                [...(input as number[])].sort((a, b) => a - b),
            );
            values.forEach((value, index) => {
                if (index % 2 === 1)
                    expect(value).toBeGreaterThanOrEqual(values[index - 1] as number);
                else if (index > 0) expect(value).toBeLessThanOrEqual(values[index - 1] as number);
            });
        }
    });
});
