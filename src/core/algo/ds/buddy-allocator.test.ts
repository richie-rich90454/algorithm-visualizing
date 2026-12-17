/**
 * buddy-allocator.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./buddy-allocator";

describe("BuddyAllocator", () => {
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

    it("coalesces a freed block with its buddy back to one block", () => {
        const frames = [
            ...mod.run({
                total: 8,
                ops: [
                    ["alloc", 2],
                    ["free", 0],
                ],
            }),
        ];
        const freeFrame = frames.find((frame) => frame.description.includes("free(h0)"))!;
        // The freed 2-block, its 2-buddy and the 4-buddy merge back into the whole 8-block.
        expect(freeFrame.entities.map((entity) => entity.label)).toContain("0+8");
        expect(frames.at(-1)?.meta.held).toBe(0);
    });
});
