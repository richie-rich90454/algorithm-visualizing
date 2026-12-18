/**
 * extended-euclid.test.ts – Minimum viable test for Extended Euclid.
 */

import { describe, expect, it } from "vitest";
import extendedEuclid from "./extended-euclid";

describe("ExtendedEuclid", () => {
    it("yields at least one frame", () => {
        const generator = extendedEuclid.run(extendedEuclid.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("satisfies the Bezout identity with the true gcd", () => {
        const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
        for (const [a, b] of [
            [48, 36],
            [240, 46],
            [17, 5],
            [0, 9],
        ] as const) {
            const frames = [...extendedEuclid.run({ a, b })];
            const meta = frames.at(-1)?.meta as { gcd: number; bezoutX: number; bezoutY: number };
            expect(meta.gcd).toBe(gcd(a, b));
            expect(a * meta.bezoutX + b * meta.bezoutY).toBe(meta.gcd);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = extendedEuclid.run(extendedEuclid.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
