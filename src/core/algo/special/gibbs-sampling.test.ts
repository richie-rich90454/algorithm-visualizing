import { describe, expect, it } from "vitest";
import mod from "./gibbs-sampling";

describe("GibbsSampling", () => {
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

    it("oracle: final mean X equals the fraction of sweeps with X=1", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const sweeps = frames.filter(
            (f) => (f.meta?.sweep as number) >= 1 && (f.meta?.sweep as number) <= 10,
        );
        const mean = sweeps.filter((f) => f.meta?.x === 1).length / sweeps.length;
        const last = frames[frames.length - 1]!;
        expect(last.meta?.meanX).toBeCloseTo(mean, 2);
    });
});
