/**
 * fermat-little.test.ts – Minimum viable test for Fermat's Little Theorem.
 */

import { describe, expect, it } from "vitest";
import fermatLittle from "./fermat-little";

describe("FermatLittle", () => {
    it("yields at least one frame", () => {
        const generator = fermatLittle.run(fermatLittle.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches an independent modular-power oracle", () => {
        const oracle = (base: number, exp: number, mod: number): number => {
            let result = 1;
            for (let i = 0; i < exp; i += 1) result = (result * base) % mod;
            return result;
        };
        const frames = [...fermatLittle.run({ a: 3, p: 7 })];
        const residues = frames.slice(1, -1).map((frame) => Number(frame.entities.at(-1)?.value));
        expect(residues).toEqual([1, 2, 3, 4, 5, 6].map((k) => oracle(3, k, 7)));
        expect(frames.at(-1)?.meta["verified"]).toBe(true);

        const composite = [...fermatLittle.run({ a: 3, p: 8 })];
        expect(composite.at(-1)?.meta["verified"]).toBe(false);

        const negative = [...fermatLittle.run({ a: -3, p: 7 })];
        expect(negative.at(-1)?.meta["verified"]).toBe(true);
    });

    it("terminates for degenerate and huge moduli", () => {
        const degenerate = [...fermatLittle.run({ a: 3, p: 1 })];
        expect(degenerate.at(-1)?.entities.length).toBeGreaterThan(0);
        const huge = [...fermatLittle.run({ a: 3, p: 1_000_000_007 })];
        expect(huge.at(-1)?.meta["complete"]).toBe(false);
        expect(huge.length).toBeLessThan(100);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = fermatLittle.run(fermatLittle.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
