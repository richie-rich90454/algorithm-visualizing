/**
 * free-list-allocator.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./free-list-allocator";

describe("FreeListAllocator", () => {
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

    it("coalesces adjacent blocks back into one when everything is freed", () => {
        const frames = [
            ...mod.run({
                total: 8,
                ops: [
                    ["alloc", 3],
                    ["alloc", 3],
                    ["free", 0],
                    ["free", 1],
                ],
            }),
        ];
        const last = frames[frames.length - 1]!;
        expect(last.meta.freeBlocks).toBe(1);
        expect(last.entities.map((entity) => entity.label)).toEqual(["0+8"]);
    });
});
