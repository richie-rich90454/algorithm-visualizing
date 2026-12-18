/**
 * radix-heap.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./radix-heap";

describe("RadixHeap", () => {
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

    it("drains the keys in sorted order", () => {
        const keys = (mod.defaultInput as { keys: number[] }).keys;
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.description).toBe(
            `Drained in monotone order [${[...keys].sort((a, b) => a - b).join(",")}].`,
        );
    });
});
