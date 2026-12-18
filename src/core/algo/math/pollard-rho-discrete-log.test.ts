import { describe, expect, it } from "vitest";
import mod from "./pollard-rho-discrete-log";

function modPow(base: number, exp: number, m: number): number {
    let result = 1;
    let b = ((base % m) + m) % m;
    let e = exp;
    while (e > 0) {
        if (e % 2 === 1) result = (result * b) % m;
        b = (b * b) % m;
        e = Math.trunc(e / 2);
    }
    return result;
}

describe("PollardRhoDiscreteLog", () => {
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
    it("returns an exponent that satisfies g^x = h mod p", () => {
        const input = mod.defaultInput as { p: number; g: number; h: number };
        const frames = [...mod.run(input)];
        const x = frames[frames.length - 1]?.meta["x"] as number;
        expect(x).toBe(7);
        expect(modPow(input.g, x, input.p)).toBe(input.h);
    });
});
