/**
 * eertree.test.ts – Minimum viable test for Eertree.
 */

import { describe, expect, it } from "vitest";
import eertree from "./eertree";

describe("Eertree", () => {
    it("yields at least one frame", () => {
        const generator = eertree.run(eertree.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = eertree.run(eertree.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("counts exactly the distinct palindromic substrings", () => {
        const distinct = (text: string): number => {
            const found = new Set<string>();
            for (let i = 0; i < text.length; i += 1) {
                for (let j = i + 1; j <= text.length; j += 1) {
                    const sub = text.slice(i, j);
                    if (sub === [...sub].reverse().join("")) found.add(sub);
                }
            }
            return found.size;
        };
        for (const text of ["ababa", "aab", "abcba", "mississippi"]) {
            const frames = [...eertree.run({ text })];
            expect(frames[frames.length - 1]?.meta["palindromes"]).toBe(distinct(text));
        }
    });
});
