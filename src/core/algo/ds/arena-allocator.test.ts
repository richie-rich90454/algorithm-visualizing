/**
 * arena-allocator.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./arena-allocator";

describe("ArenaAllocator", () => {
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

    it("tracks hand-computed bump offsets and arena rollover", () => {
        const fitting = [...mod.run({ arenaSize: 8, allocs: [2, 3, 2] })];
        expect(fitting.slice(1, 4).map((frame) => frame.meta.used)).toEqual([2, 5, 7]);
        expect(fitting.at(-1)?.meta.used).toBe(0);

        const rolled = [...mod.run({ arenaSize: 5, allocs: [4, 4] })];
        // First block fits in arena 0; the second cannot and opens arena 1.
        expect(rolled[1]?.meta.arenas).toBe(1);
        expect(rolled[2]?.meta.arenas).toBe(2);
        expect(rolled[2]?.meta.used).toBe(8);
    });
});
