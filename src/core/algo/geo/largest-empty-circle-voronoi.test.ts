/**
 * largest-empty-circle-voronoi.test.ts – Minimum viable test for Largest Empty Circle.
 */
import { describe, expect, it } from "vitest";
import mod from "./largest-empty-circle-voronoi";

describe("LargestEmptyCircle", () => {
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

    it("finds the hand-computed largest empty circle of the default rectangle", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        expect(Number(final.meta.radius)).toBeCloseTo(2.5, 9);
        const [cx, cy] = final.meta.center as [number, number];
        for (const [x, y] of (mod.defaultInput as { points: Array<[number, number]> }).points) {
            expect(Math.hypot(x - cx, y - cy)).toBeGreaterThanOrEqual(2.5 - 1e-9);
        }
    });
});
