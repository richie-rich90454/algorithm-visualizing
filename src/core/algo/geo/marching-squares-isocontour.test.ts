/**
 * marching-squares-isocontour.test.ts – Minimum viable test for Marching Squares Isocontour.
 */
import { describe, expect, it } from "vitest";
import mod from "./marching-squares-isocontour";

describe("MarchingSquaresIsocontour", () => {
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

    it("extracts the eight crossings of the single-peak field", () => {
        const frames = [...mod.run(mod.defaultInput)];
        // Hand count: each of the four cells has exactly two sign changes.
        const tally = frames.find((frame) => frame.meta.crossings !== undefined)!;
        expect(tally.meta.crossings).toBe(8);
        expect(tally.meta.segments).toBe(4);
        expect(frames[frames.length - 1]!.meta.segments).toBe(4);
    });
});
