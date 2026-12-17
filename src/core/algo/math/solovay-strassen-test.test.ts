import { describe, expect, it } from "vitest";
import mod from "./solovay-strassen-test";
describe("SolovayStrassenTest", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("agrees with trial division", () => {
        for (const n of [9, 13, 15, 17, 21, 25]) {
            const frames = [...mod.run({ n, bases: [2, 3, 5] })];
            const last = frames[frames.length - 1]!;
            let expected = n >= 2;
            for (let d = 2; d * d <= n; d += 1) if (n % d === 0) expected = false;
            expect(!last.meta["composite"]).toBe(expected);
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
