/**
 * banded-dp-approx-matching.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./banded-dp-approx-matching";

/** Plain Levenshtein distance, independent of the module's banded DP. */
function lev(a: string, b: string): number {
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [
        i,
        ...new Array<number>(b.length).fill(0),
    ]);
    for (let j = 0; j <= b.length; j += 1) (dp[0] as number[])[j] = j;
    for (let i = 1; i <= a.length; i += 1)
        for (let j = 1; j <= b.length; j += 1)
            (dp[i] as number[])[j] = Math.min(
                ((dp[i - 1] as number[])[j] as number) + 1,
                ((dp[i] as number[])[j - 1] as number) + 1,
                ((dp[i - 1] as number[])[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
            );
    return (dp[a.length] as number[])[b.length] as number;
}

/** Brute force: minimum distance from the pattern to every suffix of every text prefix. */
function bruteStarts(text: string, pattern: string, k: number): number[] {
    const starts: number[] = [];
    for (let end = 1; end <= text.length; end += 1) {
        let best = Infinity;
        for (let start = 0; start <= end; start += 1)
            best = Math.min(best, lev(pattern, text.slice(start, end)));
        if (best <= k) {
            const start = Math.max(0, end - pattern.length);
            if (!starts.includes(start)) starts.push(start);
        }
    }
    return starts;
}

describe("Banded DP Approx", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let n = 0;
        for (const fr of g) {
            expect(fr.entities.length).toBeGreaterThan(0);
            n += 1;
        }
        expect(n).toBeGreaterThan(0);
    });

    it("reports exactly the starts a brute-force minimum edit distance finds", () => {
        const cases = [
            { text: "ababcab", pattern: "abc", k: 1 },
            { text: "aaaa", pattern: "aa", k: 0 },
            { text: "abcdef", pattern: "xyz", k: 1 },
            { text: "kitten", pattern: "sitting", k: 3 },
            { text: "abc", pattern: "abc", k: 2 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const final = frames[frames.length - 1]!;
            expect(final.meta.matches, JSON.stringify(input)).toEqual(
                bruteStarts(input.text, input.pattern, input.k),
            );
        }
    });
});
