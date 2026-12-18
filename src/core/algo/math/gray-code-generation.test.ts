import { describe, expect, it } from "vitest";
import mod from "./gray-code-generation";
describe("GrayCodeGeneration", () => {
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
    it("produces every code once with one-bit adjacency", () => {
        for (const bits of [1, 2, 3, 4]) {
            const frames = [...mod.run({ bits })];
            const codes = frames.at(-1)?.meta["codes"] as number[];
            expect(new Set(codes).size).toBe(2 ** bits);
            for (let i = 1; i < codes.length; i += 1) {
                const flipped = (codes[i] as number) ^ (codes[i - 1] as number);
                expect(flipped & (flipped - 1)).toBe(0);
            }
        }
    });
});
