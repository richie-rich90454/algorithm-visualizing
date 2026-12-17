import { describe, expect, it } from "vitest";
import mod from "./bertrand-postulate-check";
describe("BertrandPostulateCheck", () => {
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
    it("reports a prime witness strictly between n and 2n", () => {
        const isPrime = (v: number): boolean => {
            if (v < 2) return false;
            for (let d = 2; d * d <= v; d += 1) if (v % d === 0) return false;
            return true;
        };
        for (const n of [2, 3, 10, 100, 1000]) {
            const frames = [...mod.run({ n })];
            const witness = frames[frames.length - 1]!.meta["witness"] as number;
            expect(isPrime(witness)).toBe(true);
            expect(witness).toBeGreaterThan(n);
            expect(witness).toBeLessThan(2 * n);
        }
    });
});
