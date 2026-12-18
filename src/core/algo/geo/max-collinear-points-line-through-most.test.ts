/**
 * max-collinear-points-line-through-most.test.ts – Minimum viable test for Max Collinear Points.
 */
import { describe, expect, it } from "vitest";
import mod from "./max-collinear-points-line-through-most";

describe("MaxCollinearPoints", () => {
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

    it("finds the four points on the diagonal y = x", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        // (0,0), (1,1), (2,2), (3,3) are collinear.
        expect(final.meta.count).toBe(4);
        expect((final.meta.members as number[]).length).toBe(4);
    });
});
