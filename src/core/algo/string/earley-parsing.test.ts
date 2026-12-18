/**
 * earley-parsing.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./earley-parsing";

describe("Earley Parsing", () => {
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

    it("accepts exactly the strings in the language of S→AB, A→a, B→b", () => {
        const accepts = (input: string): boolean => {
            const frames = [...mod.run({ input })];
            return frames[frames.length - 1]?.meta["accept"] === true;
        };
        expect(accepts("ab")).toBe(true);
        expect(accepts("aa")).toBe(false);
        expect(accepts("a")).toBe(false);
        expect(accepts("abc")).toBe(false);
        expect(accepts("")).toBe(false);
    });
});
