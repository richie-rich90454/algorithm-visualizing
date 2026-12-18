/**
 * lcs.test.ts – Minimum viable test for LCS.
 */

import { describe, expect, it } from "vitest";
import lcs from "./lcs";

describe("Lcs", () => {
    it("yields at least one frame", () => {
        const generator = lcs.run(lcs.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = lcs.run(lcs.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches an independent LCS length and returns a common subsequence", () => {
        const reference = (a: string, b: string): number => {
            const dp = Array.from({ length: a.length + 1 }, () =>
                new Array<number>(b.length + 1).fill(0),
            );
            for (let i = 1; i <= a.length; i += 1) {
                for (let j = 1; j <= b.length; j += 1) {
                    (dp[i] as number[])[j] =
                        a[i - 1] === b[j - 1]
                            ? ((dp[i - 1]?.[j - 1] ?? 0) as number) + 1
                            : Math.max(dp[i - 1]?.[j] ?? 0, dp[i]?.[j - 1] ?? 0);
                }
            }
            return dp[a.length]?.[b.length] ?? 0;
        };
        const isSubsequence = (s: string, t: string): boolean => {
            let k = 0;
            for (const ch of t) if (k < s.length && s[k] === ch) k += 1;
            return k === s.length;
        };
        for (const [a, b] of [
            ["abcde", "ace"],
            ["AGGTAB", "GXTXAYB"],
            ["", "xyz"],
            ["aaaa", "aa"],
        ] as Array<[string, string]>) {
            const frames = [...lcs.run({ a, b })];
            const answer = String(frames[frames.length - 1]?.meta?.["lcs"] ?? "");
            expect(answer.length).toBe(reference(a, b));
            expect(isSubsequence(answer, a)).toBe(true);
            expect(isSubsequence(answer, b)).toBe(true);
        }
    });
});
