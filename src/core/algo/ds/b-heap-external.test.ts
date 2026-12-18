/**
 * b-heap-external.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./b-heap-external";

describe("BHeapExternal", () => {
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

    it("paginates and reports the minimum independently", () => {
        const frames = [...mod.run({ keys: [9, 4, 7, 1] })];
        // Two pages of at most three: [1,4,7] and [9].
        expect(frames.at(-1)?.meta.pages).toBe(2);
        expect(frames.at(-1)?.description).toContain("minimum 1");
        const empty = [...mod.run({ keys: [] })];
        expect(empty.at(-1)?.meta.pages).toBe(0);
        expect(empty.at(-1)?.description).toContain("minimum -1");
    });
});
