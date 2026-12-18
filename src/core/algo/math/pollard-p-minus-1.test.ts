import { describe, expect, it } from "vitest";
import mod from "./pollard-p-minus-1";
describe("PollardPMinus1", () => {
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
    it("splits 91 and 77 into their prime factors", () => {
        for (const [n, expected] of [
            [91, [7, 13]],
            [77, [7, 11]],
        ] as Array<[number, number[]]>) {
            const frames = [...mod.run({ n, B: 3 })];
            const factors = frames[frames.length - 1]?.meta["factors"] as number[];
            expect(factors.slice().sort((a, b) => a - b)).toEqual(expected);
            expect(factors[0]! * factors[1]!).toBe(n);
        }
    });
});
