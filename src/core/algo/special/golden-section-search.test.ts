import { describe, expect, it } from "vitest";
import mod from "./golden-section-search";

describe("GoldenSectionSearch", () => {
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

    it("oracle: final bracket contains the minimizer x=2", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const { a, b, width } = last.meta as { a: number; b: number; width: number };
        expect(a).toBeLessThanOrEqual(2);
        expect(b).toBeGreaterThanOrEqual(2);
        expect(width).toBeLessThan(1);
    });
});
