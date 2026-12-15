/**
 * bit-parallel-lcs.test.ts – Compares the bit-parallel result with table DP.
 */

import { describe, expect, it } from "vitest";
import mod from "./bit-parallel-lcs";

/** Independent oracle: classic O(n·m) dynamic program. */
function lcs(a: string, b: string): number {
    const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
        new Array<number>(b.length + 1).fill(0),
    );
    for (let i = 1; i <= a.length; i += 1) {
        for (let j = 1; j <= b.length; j += 1) {
            dp[i]![j] =
                a[i - 1] === b[j - 1]
                    ? (dp[i - 1]![j - 1] ?? 0) + 1
                    : Math.max(dp[i - 1]![j] ?? 0, dp[i]![j - 1] ?? 0);
        }
    }
    return dp[a.length]![b.length] ?? 0;
}

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

describe("Bit-Parallel LCS", () => {
    it("matches the dynamic program on several pairs", () => {
        const pairs: Array<[string, string]> = [
            ["abracadabra", "bcadbra"],
            ["abc", "ac"],
            ["ab", "ba"],
            ["", "abc"],
            ["abc", ""],
            ["aaaa", "aa"],
            ["the quick brown fox", "a quick bronze axiom"],
        ];
        for (const [a, b] of pairs) {
            const all = collect({ a, b });
            expect(all[all.length - 1]!.meta.lcs).toBe(lcs(a, b));
        }
    });

    it("handles more than 32 columns through BigInt masks", () => {
        const b = "abcdefghijklmnopqrstuvwxyz0123456789";
        const a = "z9y8x7w6v5u4t3s2r1q0ponmlkjihgfedcba";
        const all = collect({ a, b });
        expect(all[all.length - 1]!.meta.lcs).toBe(lcs(a, b));
    });

    it("emits well-formed, in-range, deterministic frames", () => {
        const first = collect();
        const second = collect();
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));

        const lines = new Set<number>();
        first.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
        expect(first.length).toBeLessThan(1000);
    });
});
