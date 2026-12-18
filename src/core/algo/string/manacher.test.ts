/**
 * manacher.test.ts – Minimum viable test for Manacher.
 */

import { describe, expect, it } from "vitest";
import manacher from "./manacher";

describe("Manacher", () => {
    it("yields at least one frame", () => {
        const generator = manacher.run(manacher.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finds the longest palindromic substring", () => {
        const cases: Array<[string, number]> = [
            ["babadcdabab", 11],
            ["cbbd", 2],
            ["forgeeksskeegfor", 10],
            ["abcde", 1],
            ["", 0],
        ];
        for (const [text, length] of cases) {
            const frames = [...manacher.run({ text })];
            expect(frames[frames.length - 1]!.meta["longestLen"], text).toBe(length);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = manacher.run(manacher.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
