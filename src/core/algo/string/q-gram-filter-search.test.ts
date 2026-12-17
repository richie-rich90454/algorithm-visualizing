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
});
