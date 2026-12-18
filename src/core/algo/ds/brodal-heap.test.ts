/**
 * brodal-heap.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./brodal-heap";

describe("BrodalHeap", () => {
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
        const last = [...mod.run({ keys: [5, 2, 8, 1] })].at(-1)!;
        expect(last.description).toBe("Drained in order [1,2,5,8] with zero violations.");
    });
});
