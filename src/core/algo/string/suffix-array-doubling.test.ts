/**
 * suffix-array-doubling.test.ts – Minimum viable test for Suffix Array.
 */

import { describe, expect, it } from "vitest";
import suffixArrayDoubling from "./suffix-array-doubling";

describe("SuffixArrayDoubling", () => {
    it("yields at least one frame", () => {
        const generator = suffixArrayDoubling.run(suffixArrayDoubling.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = suffixArrayDoubling.run(suffixArrayDoubling.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the brute-force suffix array", () => {
        for (const text of ["banana", "mississippi", "aaaa", "abababab", "abc"]) {
            const frames = [...suffixArrayDoubling.run({ text })];
            const final = frames[frames.length - 1];
            const expected = text
                .split("")
                .map((_, i) => i)
                .sort((a, b) => {
                    const sa = text.slice(a);
                    const sb = text.slice(b);
                    return sa < sb ? -1 : sa > sb ? 1 : 0;
                });
            expect(final?.meta["suffixArray"], text).toEqual(expected);
        }
    });
});
