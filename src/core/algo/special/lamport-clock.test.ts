import { describe, expect, it } from "vitest";
import mod from "./lamport-clock";

describe("LamportClock", () => {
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

    it("oracle: causal chain yields strictly increasing stamps [2,4,6]", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames[frames.length - 1]!.meta?.clocks).toEqual([2, 4, 6]);
    });
});
