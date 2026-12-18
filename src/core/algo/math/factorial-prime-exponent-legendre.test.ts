import { describe, expect, it } from "vitest";
import mod from "./factorial-prime-exponent-legendre";
describe("FactorialPrimeExponentLegendre", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("matches the Legendre closed form", () => {
        const vp = (n: number, p: number): number => {
            let sum = 0;
            for (let q = p; q <= n; q *= p) sum += Math.trunc(n / q);
            return sum;
        };
        for (const [n, p] of [
            [25, 5],
            [100, 2],
            [10, 3],
            [10000, 2],
        ] as const) {
            const frames = [...mod.run({ n, p })];
            expect(frames.at(-1)?.meta["v"]).toBe(vp(n, p));
        }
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
