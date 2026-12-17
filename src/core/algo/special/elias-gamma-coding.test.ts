import { describe, expect, it } from "vitest";
import mod from "./elias-gamma-coding";

describe("EliasGammaCoding", () => {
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

    it("oracle: gamma codes for [1..5] match the textbook bit string", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        expect(last.meta?.bits).toBe("10100110010000101");
        expect(last.meta?.roundTrip).toBe(true);
    });
});
