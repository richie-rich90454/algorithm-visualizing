/**
 * tonelli-shanks.test.ts – Minimum viable test for Tonelli-Shanks.
 */

import { describe, expect, it } from "vitest";
import tonelliShanks from "./tonelli-shanks";

describe("TonelliShanks", () => {
    it("yields at least one frame", () => {
        const generator = tonelliShanks.run(tonelliShanks.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = tonelliShanks.run(tonelliShanks.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("returns a true square root for every residue", () => {
        const cases: Array<[number, number]> = [
            [5, 41],
            [2, 7],
            [0, 13],
            [-5, 41],
            [3, 11],
            [8, 17],
        ];
        for (const [n, p] of cases) {
            const frames = [...tonelliShanks.run({ n, p })];
            const root = frames[frames.length - 1]?.meta?.["root"] as number;
            const residue = ((n % p) + p) % p;
            expect((((root * root - residue) % p) + p) % p).toBe(0);
        }
    });

    it("falls back to a prime modulus for degenerate p", () => {
        for (const p of [0, 1, -3, 9]) {
            const frames = [...tonelliShanks.run({ n: 5, p })];
            const root = frames[frames.length - 1]?.meta?.["root"] as number;
            expect((root * root) % 41).toBe(5);
        }
    });
});
