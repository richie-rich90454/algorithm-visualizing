import { describe, expect, it } from "vitest";
import mod from "./bk-tree";

describe("BK-Tree", () => {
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

    it("reports the brute-force nearest point", () => {
        const points = [
            [2, 3],
            [5, 1],
            [7, 6],
            [1, 7],
        ];
        const query = [4, 2];
        const frames = [...mod.run({ points, query })];
        expect(frames.at(-1)?.meta.nearest).toEqual([5, 1]);
        expect(frames.some((frame) => frame.description.startsWith("d(query, (5,1)) = 1.41"))).toBe(
            true,
        );
    });
});
