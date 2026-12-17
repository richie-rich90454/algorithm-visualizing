import { describe, expect, it } from "vitest";
import mod from "./primitive-root-search";
describe("PrimitiveRootSearch", () => {
    it("matches brute force for small primes", () => {
        const order = (g: number, p: number): number => {
            let v = g % p;
            let k = 1;
            while (v !== 1) {
                v = (v * g) % p;
                k += 1;
            }
            return k;
        };
        for (const p of [5, 7, 11, 13, 17, 19, 23, 29, 31]) {
            let expected = 0;
            for (let g = 2; g < p; g += 1)
                if (order(g, p) === p - 1) {
                    expected = g;
                    break;
                }
            const frames = [...mod.run({ p })];
            expect(frames[frames.length - 1]?.meta["root"], `p=${p}`).toBe(expected);
        }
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
