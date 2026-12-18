/**
 * bucket-heap.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./bucket-heap";

describe("BucketHeap", () => {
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

    it("extracts every key in sorted order", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const keys = (mod.defaultInput as { keys: number[] }).keys;
        const expected = [...keys].sort((a, b) => a - b).join(",");
        expect(frames[frames.length - 1]?.description).toBe(`Drained in order [${expected}].`);
    });
});
