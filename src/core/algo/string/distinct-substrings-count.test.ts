/**
 * distinct-substrings-count.test.ts – Independent enumeration oracle, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./distinct-substrings-count";

describe("Distinct Substrings Count", () => {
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

    it("counts distinct substrings independently of the module's set", () => {
        for (const text of ["aba", "aaaa", "abcab", "mississippi", ""]) {
            const frames = [...mod.run({ text })];
            const last = frames[frames.length - 1]!;
            const expected = new Set<string>();
            for (let i = 0; i < text.length; i += 1) {
                for (let j = i + 1; j <= text.length; j += 1) expected.add(text.slice(i, j));
            }
            expect(last.meta["count"], JSON.stringify(text)).toBe(expected.size);
        }
    });
});
