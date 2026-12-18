import { describe, expect, it } from "vitest";
import mod from "./farey-sequence";
describe("FareySequence", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("matches the known Farey term counts", () => {
        const four = [...mod.run({ order: 4 })];
        expect(four.at(-1)?.meta["count"]).toBe(7);
        expect(four.at(-1)?.entities.map((entity) => entity.label)).toEqual([
            "0/1",
            "1/4",
            "1/3",
            "1/2",
            "2/3",
            "3/4",
            "1/1",
        ]);
        const eight = [...mod.run({ order: 8 })];
        expect(eight.at(-1)?.meta["count"]).toBe(23);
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
});
