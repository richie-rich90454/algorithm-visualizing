/**
 * crt-coprime.test.ts – Minimum viable test for CRT (coprime).
 */

import { describe, expect, it } from "vitest";
import crtCoprime from "./crt-coprime";

describe("CrtCoprime", () => {
    it("yields at least one frame", () => {
        const generator = crtCoprime.run(crtCoprime.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("solution satisfies every congruence", () => {
        for (const { remainders, moduli } of [
            { remainders: [2, 3, 2], moduli: [3, 5, 7] },
            { remainders: [1, 2], moduli: [4, 5] },
            { remainders: [0, 0, 0], moduli: [2, 3, 5] },
        ]) {
            const frames = [...crtCoprime.run({ remainders, moduli })];
            const solution = Number(frames.at(-1)?.meta["solution"]);
            moduli.forEach((m, i) => expect(((solution % m) + m) % m).toBe(remainders[i]));
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = crtCoprime.run(crtCoprime.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
