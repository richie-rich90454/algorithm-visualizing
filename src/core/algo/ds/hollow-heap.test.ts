/**
 * hollow-heap.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./hollow-heap";

describe("HollowHeap", () => {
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

    it("extracts the true minimum and leaves the remaining live keys", () => {
        const input = mod.defaultInput as { keys: number[]; decrease: [number, number] };
        const [from, to] = input.decrease;
        const live = [...input.keys];
        const at = live.indexOf(from);
        if (at >= 0) live[at] = to;
        const sorted = live.sort((a, b) => a - b);
        const frames = [...mod.run(mod.defaultInput)];
        const extract = frames.find((frame) => frame.meta.extracted !== undefined)!;
        expect(extract.meta.extracted).toBe(sorted[0]);
        expect(frames[frames.length - 1]?.meta.remaining).toEqual(sorted.slice(1));
    });
});
