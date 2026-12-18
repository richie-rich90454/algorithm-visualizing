/**
 * set-horspool-search.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./set-horspool-search";

describe("Set Horspool", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("reports every pattern occurrence with its position", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1] as { meta: Record<string, unknown> };
        expect(final.meta["hits"]).toEqual(["ab@0", "ab@2", "bc@3", "ab@5"]);
    });

    it("agrees with a naive multi-pattern search", () => {
        const cases: Array<{ text: string; patterns: string[] }> = [
            { text: "ababcab", patterns: ["ab", "bc"] },
            { text: "aaaaa", patterns: ["aa", "aaa"] },
            { text: "mississippi", patterns: ["issi", "ppi", "zz"] },
            { text: "abcabcabc", patterns: ["abc", "bca", "c"] },
        ];
        for (const { text, patterns } of cases) {
            const expected: string[] = [];
            for (let pos = 0; pos < text.length; pos += 1) {
                for (const pat of patterns) {
                    if (text.slice(pos, pos + pat.length) === pat) expected.push(`${pat}@${pos}`);
                }
            }
            const frames = [...mod.run({ text, patterns })];
            expect(frames[frames.length - 1]?.meta["hits"], text).toEqual(expected);
        }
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
});
