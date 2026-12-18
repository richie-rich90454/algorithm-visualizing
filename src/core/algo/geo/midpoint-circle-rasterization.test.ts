/** midpoint-circle-rasterization.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./midpoint-circle-rasterization";

describe("MidpointCircleRasterization", () => {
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

    it("places every pixel within half a cell of the true circle", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const pixels = frames[frames.length - 1]!.meta.pixels as string[];
        expect(pixels.length).toBe(16);
        for (const pixel of pixels) {
            const [x, y] = pixel.split(",").map(Number);
            expect(Math.abs(Math.hypot(x!, y!) - 3)).toBeLessThan(0.6);
        }
    });
});
