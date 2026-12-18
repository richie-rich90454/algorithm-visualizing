/** lattice-points-gauss-circle.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./lattice-points-gauss-circle";

describe("LatticePointsGaussCircle", () => {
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

    it("counts the 13 lattice points of the radius-2 disk", () => {
        const frames = [...mod.run(mod.defaultInput)];
        // Hand count: 5 on x=0, 3 each on x=±1, 1 each on x=±2.
        expect(frames[frames.length - 1]!.meta.count).toBe(13);
    });
});
