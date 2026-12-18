/** line-arrangement-incremental.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./line-arrangement-incremental";

describe("LineArrangementIncremental", () => {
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

    it("records exactly the pairwise crossings of the default lines", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const vertices = frames[frames.length - 1]!.meta.vertices as string[];
        // y=x, y=-x+4, y=1 cross at (1,1), (2,2), (3,1).
        expect([...vertices].sort()).toEqual(["1,1", "2,2", "3,1"]);
    });
});
