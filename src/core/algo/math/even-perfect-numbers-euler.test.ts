import { describe, expect, it } from "vitest";
import mod from "./even-perfect-numbers-euler";
describe("EvenPerfectNumbersEuler", () => {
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
    it("builds 496 and 8128 from Mersenne primes", () => {
        for (const [p, expected] of [
            [5, 496],
            [7, 8128],
        ]) {
            const frames = [...mod.run({ p })];
            const last = frames[frames.length - 1]?.meta;
            expect(last["perf"]).toBe(expected);
            expect(last["perfect"]).toBe(true);
        }
        const composite = [...mod.run({ p: 11 })];
        expect(composite[composite.length - 1]?.meta["perfect"]).toBe(false);
    });
});
