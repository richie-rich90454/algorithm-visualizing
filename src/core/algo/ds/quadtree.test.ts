import { describe, expect, it } from "vitest";
import mod from "./quadtree";

describe("Quadtree", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const first = g.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of g) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the true nearest neighbor of the query", () => {
        const input = mod.defaultInput as { points: number[][]; query: number[] };
        const nearest = [...mod.run(mod.defaultInput)].at(-1)?.meta.nearest as number[];
        const q = input.query;
        const distance = (p: number[]): number =>
            Math.hypot((p[0] ?? 0) - (q[0] ?? 0), (p[1] ?? 0) - (q[1] ?? 0));
        const expected = input.points.reduce((best, p) =>
            distance(p) < distance(best) ? p : best,
        );
        expect(nearest).toEqual(expected);
    });
});
