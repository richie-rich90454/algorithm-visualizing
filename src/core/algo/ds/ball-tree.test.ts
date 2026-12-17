import { describe, expect, it } from "vitest";
import mod from "./ball-tree";

describe("Ball Tree", () => {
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

    it("agrees with brute-force nearest neighbor", () => {
        const points = [
            [2, 3],
            [5, 1],
            [7, 6],
            [1, 7],
        ];
        const query = [4, 2];
        let best = points[0]!;
        let bestDistance = Infinity;
        for (const point of points) {
            const distance = Math.hypot(point[0]! - query[0]!, point[1]! - query[1]!);
            if (distance < bestDistance) {
                bestDistance = distance;
                best = point;
            }
        }
        const final = [...mod.run({ points, query })].at(-1)!;
        expect(final.meta.nearest).toEqual(best);
        expect(final.description).toContain(`(${best[0]},${best[1]})`);
    });
});
