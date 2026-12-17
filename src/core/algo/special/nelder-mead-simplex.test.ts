import { describe, expect, it } from "vitest";
import mod from "./nelder-mead-simplex";

describe("NelderMeadSimplex", () => {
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

    it("oracle: each displayed f matches (x-2)^2+(y-1)^2", () => {
        for (const frame of mod.run(mod.defaultInput)) {
            for (const e of frame.entities) {
                const m = /^\(([-\d.]+),([-\d.]+)\)=([-\d.]+)$/.exec(String(e.label))!;
                const x = Number(m[1]);
                const y = Number(m[2]);
                expect(Number(m[3])).toBeCloseTo((x - 2) ** 2 + (y - 1) ** 2, 1);
            }
        }
    });
});
