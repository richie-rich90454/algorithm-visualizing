/**
 * line-circle-intersection-points.test.ts – Minimum viable test.
 */
import { describe, expect, it } from "vitest";
import lc from "./line-circle-intersection-points";

describe("LineCircleIntersectionPoints", () => {
    it("yields at least one frame", () => {
        const generator = lc.run(lc.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = lc.run(lc.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("places both hits on the circle of radius 2 about (2, 1)", () => {
        const frames = [...lc.run(lc.defaultInput)];
        const points = frames[frames.length - 1]!.meta.points as string[];
        expect(points.length).toBe(2);
        for (const point of points) {
            const [x, y] = point.split(",").map(Number);
            expect(Math.hypot(x! - 2, y! - 1)).toBeCloseTo(2, 1);
        }
    });
});
