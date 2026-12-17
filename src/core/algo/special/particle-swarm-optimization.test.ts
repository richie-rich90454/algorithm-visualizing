import { describe, expect, it } from "vitest";
import mod from "./particle-swarm-optimization";

describe("ParticleSwarmOptimization", () => {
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

    it("oracle: global-best fitness is monotone and consistent", () => {
        let prev = Infinity;
        for (const frame of mod.run(mod.defaultInput)) {
            const g = frame.meta?.gbest as number;
            const fit = frame.meta?.gfit as number;
            expect(fit).toBeCloseTo((g - 3) ** 2, 2);
            expect(fit).toBeLessThanOrEqual(prev + 1e-9);
            prev = fit;
        }
    });
});
