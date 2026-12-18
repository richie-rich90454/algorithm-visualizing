/**
 * q-gram-filter-search.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./q-gram-filter-search";

describe("Q-Gram Filter", () => {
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

    it("finds every occurrence in a longer text", () => {
        const text = "abc".repeat(10);
        const list = [...mod.run({ text, pattern: "abc", q: 2 })];
        const final = list[list.length - 1];
        expect(final?.meta.matches).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24, 27]);
    });

    it("agrees with a naive search", () => {
        const cases: Array<[string, string, number]> = [
            ["ababcab", "abc", 2],
            ["mississippi", "issi", 2],
            ["aaaaa", "aaa", 1],
            ["abcabcabc", "abc", 3],
            ["abcdef", "zz", 1],
        ];
        for (const [text, pattern, q] of cases) {
            const list = [...mod.run({ text, pattern, q })];
            const expected: number[] = [];
            for (let i = 0; i + pattern.length <= text.length; i += 1) {
                if (text.slice(i, i + pattern.length) === pattern) expected.push(i);
            }
            expect(list[list.length - 1]?.meta.matches, `${text}/${pattern}`).toEqual(expected);
        }
    });
});
