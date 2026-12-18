/**
 * cyk-parsing.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./cyk-parsing";

describe("CYK Parsing", () => {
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

    it("accepts exactly the derivable strings of S -> AB, A -> a, B -> b", () => {
        for (const input of ["", "a", "b", "ab", "ba", "aab", "abb", "abab"]) {
            const frames = [...mod.run({ input })];
            const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
            expect(meta["accept"], JSON.stringify(input)).toBe(input === "ab");
        }
    });
});
