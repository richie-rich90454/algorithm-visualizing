import { describe, expect, it } from "vitest";
import mod from "./hamming-code-encode-decode";
describe("HammingCodeEncodeDecode", () => {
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
    it("locates and fixes a single-bit error for every data word and position", () => {
        for (let word = 0; word < 16; word += 1) {
            const data = [(word >> 3) & 1, (word >> 2) & 1, (word >> 1) & 1, word & 1];
            for (let error = 1; error <= 7; error += 1) {
                const frames = [...mod.run({ data, error })];
                const meta = frames.at(-1)?.meta as Record<string, unknown>;
                expect(meta["syn"]).toBe(error);
                expect(meta["fixed"]).toBe(true);
            }
        }
    });
});
