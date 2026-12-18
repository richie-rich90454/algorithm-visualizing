/** incremental-2d-linear-programming.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./incremental-2d-linear-programming";

describe("Incremental2dLinearProgramming", () => {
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

    it("reaches the hand-computed optimum of the triangle", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        // Objective (1,1): the vertices are (0,0), (6,0), (0,3), so max = 6 at (6,0).
        expect(final.meta.optimum).toEqual([6, 0]);
        expect(final.meta.value).toBe(6);
    });
});
