import { describe, expect, it } from "vitest";
import mod from "./sieve-of-sundaram";
describe("SieveOfSundaram", () => {
    it("lists exactly the primes up to 30", () => {
        const frames = [...mod.run({ limit: 30 })];
        const last = frames[frames.length - 1]!;
        expect(last.entities.map((entity) => entity.value)).toEqual([
            2, 3, 5, 7, 11, 13, 17, 19, 23, 29,
        ]);
    });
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
});
