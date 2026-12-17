import { describe, expect, it } from "vitest";
import mod from "./tabu-search";

describe("TabuSearch", () => {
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

    it("oracle: best solution improves and is consistent", () => {
        let prev = Infinity;
        for (const frame of mod.run(mod.defaultInput)) {
            const best = frame.meta?.best as number;
            const fit = frame.meta?.bestFit as number;
            expect(fit).toBe((best - 2) ** 2);
            expect(fit).toBeLessThanOrEqual(prev);
            prev = fit;
        }
        expect(prev).toBeLessThan(36);
    });
});
