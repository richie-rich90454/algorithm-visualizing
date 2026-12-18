import { describe, expect, it } from "vitest";
import mod from "./reservoir-sampling";

describe("ReservoirSampling", () => {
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

    it("oracle: final reservoir is a size-k subset of the stream", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const res = frames[frames.length - 1]!.meta?.reservoir as number[];
        expect(res).toHaveLength(3);
        for (const v of res) expect([5, 1, 8, 3, 7, 2, 6, 4]).toContain(v);
    });
});
