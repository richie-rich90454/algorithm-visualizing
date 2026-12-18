/**
 * longest-common-prefix-dp.test.ts – Minimum viable test for LCP DP.
 */

import { describe, expect, it } from "vitest";
import longestCommonPrefixDp from "./longest-common-prefix-dp";

describe("LongestCommonPrefixDp", () => {
    it("yields at least one frame", () => {
        const generator = longestCommonPrefixDp.run(longestCommonPrefixDp.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finds the longest common prefix across all suffix pairs", () => {
        const cases: Array<[string, string, number]> = [
            ["ababca", "abacab", 3],
            ["abcdef", "cdef", 4],
            ["xy", "xy", 2],
            ["abc", "xyz", 0],
            ["aaaa", "aa", 2],
        ];
        for (const [a, b, expected] of cases) {
            const frames = [...longestCommonPrefixDp.run({ a, b })];
            expect(frames[frames.length - 1]!.meta["bestLen"]).toBe(expected);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = longestCommonPrefixDp.run(longestCommonPrefixDp.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
