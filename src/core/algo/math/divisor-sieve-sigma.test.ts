import { describe, expect, it } from "vitest";
import mod from "./divisor-sieve-sigma";
describe("DivisorSieveSigma", () => {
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
    it("reports sigma(12) equal to the direct divisor sum", () => {
        const frames = [...mod.run({ n: 12 })];
        const sigma = Number(frames[frames.length - 1]?.meta["sigma"]);
        let expected = 0;
        for (let d = 1; d <= 12; d += 1) if (12 % d === 0) expected += d;
        expect(sigma).toBe(expected);
        expect(sigma).toBe(28);
    });
});
