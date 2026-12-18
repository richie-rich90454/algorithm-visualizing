/**
 * longest-common-substring.test.ts – Minimum viable test for LCS.
 */

import { describe, expect, it } from "vitest";
import longestCommonSubstring from "./longest-common-substring";

describe("LongestCommonSubstring", () => {
    it("yields at least one frame", () => {
        const generator = longestCommonSubstring.run(longestCommonSubstring.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches a brute-force longest common substring", () => {
        const cases: Array<[string, string]> = [
            ["abacaba", "cabac"],
            ["abcdef", "xyz"],
            ["aaaa", "aa"],
            ["banana", "ananas"],
        ];
        for (const [a, b] of cases) {
            let expected = "";
            for (let i = 0; i < a.length; i += 1) {
                for (let j = i + 1; j <= a.length; j += 1) {
                    const sub = a.slice(i, j);
                    if (sub.length > expected.length && b.includes(sub)) expected = sub;
                }
            }
            const frames = [...longestCommonSubstring.run({ a, b })];
            const meta = frames[frames.length - 1]!.meta;
            const value = (meta["matches"] as string[])[0] ?? "";
            expect(value.length).toBe(expected.length);
            if (value.length > 0) expect(b.includes(value)).toBe(true);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = longestCommonSubstring.run(longestCommonSubstring.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
