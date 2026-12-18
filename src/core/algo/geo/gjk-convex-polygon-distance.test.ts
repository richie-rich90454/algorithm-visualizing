/**
 * gjk-convex-polygon-distance.test.ts – Minimum viable test for GJK Convex Polygon Distance.
 */
import { describe, expect, it } from "vitest";
import mod from "./gjk-convex-polygon-distance";

describe("GjkDistance", () => {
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

    it("reports zero distance when one polygon contains the other", () => {
        const final = (input: unknown) => {
            const frames = [...mod.run(input)];
            return frames[frames.length - 1]!;
        };
        const outer = [
            [0, 0],
            [4, 0],
            [4, 4],
            [0, 4],
        ];
        const inner = [
            [1, 1],
            [2, 1],
            [2, 2],
            [1, 2],
        ];
        expect(Number(final({ a: outer, b: inner }).meta["distance"])).toBe(0);
        const separated = [
            [3, 0],
            [4, 0],
            [4, 1],
            [3, 1],
        ];
        expect(Number(final({ a: inner, b: separated }).meta["distance"])).toBeCloseTo(1, 12);
    });
});
