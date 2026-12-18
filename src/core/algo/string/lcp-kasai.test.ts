/**
 * lcp-kasai.test.ts – Minimum viable test for the LCP (Kasai) array.
 */

import { describe, expect, it } from "vitest";
import lcpKasai from "./lcp-kasai";

describe("LcpKasai", () => {
    it("yields at least one frame", () => {
        const generator = lcpKasai.run(lcpKasai.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches a direct pairwise LCP computation", () => {
        const text = "banana";
        const sa = [5, 3, 1, 0, 4, 2];
        const expected = sa.slice(1).map((start, index) => {
            const prev = sa[index]!;
            let length = 0;
            while (
                start + length < text.length &&
                prev + length < text.length &&
                text[start + length] === text[prev + length]
            ) {
                length += 1;
            }
            return length;
        });
        const frames = [...lcpKasai.run({ text, suffixArray: sa })];
        expect(frames[frames.length - 1]!.meta["lcp"]).toEqual(expected);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = lcpKasai.run(lcpKasai.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
