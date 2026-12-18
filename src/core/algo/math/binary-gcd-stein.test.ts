import { describe, expect, it } from "vitest";
import mod from "./binary-gcd-stein";
describe("BinaryGcdStein", () => {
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
    it("matches Euclid's gcd, including pairs needing many subtractions", () => {
        const euclid = (x: number, y: number): number => (y === 0 ? x : euclid(y, x % y));
        const pairs: Array<[number, number]> = [
            [48, 36],
            [3, 1000000],
            [1, 999983],
            [270, 192],
            [17, 5],
            [100000, 99999],
        ];
        for (const [a, b] of pairs) {
            const frames = [...mod.run({ a, b })];
            const final = frames[frames.length - 1]!;
            expect(final.meta["gcd"]).toBe(euclid(a, b));
        }
    });
});
