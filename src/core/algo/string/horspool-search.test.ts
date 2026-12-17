/**
 * horspool-search.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./horspool-search";

describe("Horspool Search", () => {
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

    it("reports every occurrence, including overlapping ones", () => {
        const cases: Array<[string, string]> = [
            ["abcabcabc", "abc"],
            ["aaaa", "aa"],
            ["ababab", "aba"],
            ["hello world", "o"],
            ["xyz", "q"],
        ];
        for (const [text, pattern] of cases) {
            const frames = [...mod.run({ text, pattern })];
            const matches = frames[frames.length - 1]?.meta["matches"] as number[];
            const expected: number[] = [];
            for (let i = 0; i + pattern.length <= text.length; i += 1) {
                if (text.slice(i, i + pattern.length) === pattern) expected.push(i);
            }
            expect(matches, `${pattern} in ${text}`).toEqual(expected);
        }
    });
});
