import { describe, expect, it } from "vitest";
import mod from "./misra-gries-summary";

describe("MisraGriesSummary", () => {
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

    it("oracle: the guaranteed heavy hitter a survives", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(String(frames[frames.length - 1]!.meta?.counters)).toContain("a=");
    });
});
