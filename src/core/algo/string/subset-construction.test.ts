/**
 * subset-construction.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./subset-construction";

describe("Subset Construction", () => {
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

    it("builds a DFA whose language matches the regex (independent oracle)", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]!.meta as {
            transitions: Record<string, number>;
            accepting: number[];
        };
        const accepts = (word: string): boolean => {
            let state = 0;
            for (const ch of word) {
                const next = meta.transitions[`${state},${ch}`];
                if (next === undefined) return false;
                state = next;
            }
            return meta.accepting.includes(state);
        };
        const oracle = /^(?:a(b|c))$/;
        for (const word of ["", "a", "ab", "ac", "abc", "b", "aa", "ca"]) {
            expect(accepts(word)).toBe(oracle.test(word));
        }
    });
});
