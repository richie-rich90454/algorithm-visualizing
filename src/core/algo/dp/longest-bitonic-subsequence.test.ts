import { describe, expect, it } from "vitest";
import mod from "./longest-bitonic-subsequence";

describe("LongestBitonicSubsequence", () => {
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

    it("finds the longest bitonic length", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames[frames.length - 1]?.meta.answer).toBe(6);
        const increasing = [...mod.run({ nums: [1, 2, 3] })];
        expect(increasing[increasing.length - 1]?.meta.answer).toBe(3);
    });
});
