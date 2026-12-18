import { describe, expect, it } from "vitest";
import mod from "./schwartz-zippel-identity";

describe("SchwartzZippelIdentity", () => {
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

    it("oracle: the two polynomials agree at every sampled point", () => {
        for (const frame of mod.run(mod.defaultInput)) {
            for (const e of frame.entities) {
                if (e.id.startsWith("pt-") && e.id !== "pt-empty") expect(e.value).toBe(0);
            }
        }
    });
});
