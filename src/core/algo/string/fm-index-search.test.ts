/**
 * fm-index-search.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./fm-index-search";

describe("FM-Index Search", () => {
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

    it("reports exactly the number of pattern occurrences", () => {
        const cases: Array<[string, string, number]> = [
            ["banana", "ana", 2],
            ["mississippi", "ssi", 2],
            ["aaaa", "aa", 3],
            ["ababab", "ab", 3],
            ["abc", "z", 0],
        ];
        for (const [text, pattern, expected] of cases) {
            const frames = [...mod.run({ text, pattern })];
            const last = frames[frames.length - 1]!;
            expect(last.meta["count"]).toBe(expected);
        }
    });
});
