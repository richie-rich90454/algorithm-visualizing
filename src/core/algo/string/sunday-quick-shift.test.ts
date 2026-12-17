/**
 * sunday-quick-shift.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./sunday-quick-shift";

describe("Sunday Quick Search", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("reports every match, even late in a long text (independent oracle)", () => {
        const text = `${"z".repeat(30)}abc${"z".repeat(5)}abc`;
        const list = [...mod.run({ text, pattern: "abc" })];
        const expected: number[] = [];
        for (let i = text.indexOf("abc"); i >= 0; i = text.indexOf("abc", i + 1)) expected.push(i);
        expect(list[list.length - 1]?.meta["matches"]).toEqual(expected);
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
