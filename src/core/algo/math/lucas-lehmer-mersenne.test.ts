import { describe, expect, it } from "vitest";
import mod from "./lucas-lehmer-mersenne";
describe("LucasLehmerMersenne", () => {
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
    it("classifies Mersenne numbers by known primality", () => {
        for (const p of [3, 5, 7, 13, 17, 19]) {
            const frames = [...mod.run({ p })];
            expect(frames.at(-1)?.meta["prime"]).toBe(true);
        }
        for (const p of [11, 23]) {
            const frames = [...mod.run({ p })];
            expect(frames.at(-1)?.meta["prime"]).toBe(false);
        }
    });
});
