/**
 * wu-manber-search.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./wu-manber-search";

describe("Wu-Manber", () => {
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

    it("reports every occurrence of every pattern (independent oracle)", () => {
        const text = "ababcab";
        const patterns = ["ab", "bc"];
        const frames = [...mod.run({ text, patterns })];
        const hits = (frames[frames.length - 1]?.meta["hits"] as string[]) ?? [];
        const expected: string[] = [];
        for (let start = 0; start < text.length; start += 1) {
            for (const pattern of patterns) {
                if (text.startsWith(pattern, start)) expected.push(`${pattern}@${start}`);
            }
        }
        expect(hits).toEqual(expected);
    });
});
