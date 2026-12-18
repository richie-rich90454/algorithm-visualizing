/**
 * interval-heap.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./interval-heap";

describe("IntervalHeap", () => {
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

    it("exposes the true minimum and maximum of the keys", () => {
        const keys = (mod.defaultInput as { keys: number[] }).keys;
        const frames = [...mod.run(mod.defaultInput)];
        const values = frames[frames.length - 1]!.entities.map((entity) => entity.value as number);
        expect(Math.min(...values)).toBe(Math.min(...keys));
        expect(Math.max(...values)).toBe(Math.max(...keys));
    });
});
