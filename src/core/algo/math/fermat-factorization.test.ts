import { describe, expect, it } from "vitest";
import mod from "./fermat-factorization";
describe("FermatFactorization", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("factors match their product for several inputs", () => {
        for (const n of [77, 15, 143, 9, 91]) {
            const frames = [...mod.run({ n })];
            const factors = frames.at(-1)?.meta["factors"];
            if (Array.isArray(factors)) {
                const [f1, f2] = factors as number[];
                expect(f1! * f2!).toBe(n);
            }
        }
        const nine = [...mod.run({ n: 9 })];
        expect(nine.at(-1)?.meta["factors"]).toEqual([3, 3]);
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
