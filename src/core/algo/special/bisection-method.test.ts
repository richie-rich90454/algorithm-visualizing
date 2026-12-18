import { describe, expect, it } from "vitest";
import mod from "./bisection-method";

describe("BisectionMethod", () => {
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

    it("oracle: final bracket still contains the root of x^3-x-2", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const { a, b, width } = last.meta as { a: number; b: number; width: number };
        expect(a).toBeLessThanOrEqual(1.5214);
        expect(b).toBeGreaterThanOrEqual(1.5214);
        expect(width).toBeLessThan(0.01);
    });
});
