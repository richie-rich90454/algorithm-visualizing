/**
 * knuth-morris-pratt.test.ts – Minimum viable test for KMP.
 */

import { describe, expect, it } from "vitest";
import knuthMorrisPratt from "./knuth-morris-pratt";

describe("KnuthMorrisPratt", () => {
    it("yields at least one frame", () => {
        const generator = knuthMorrisPratt.run(knuthMorrisPratt.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches a brute-force search", () => {
        const brute = (text: string, pattern: string): number[] => {
            const hits: number[] = [];
            if (pattern.length === 0) return hits;
            for (let i = 0; i + pattern.length <= text.length; i += 1) {
                let ok = true;
                for (let j = 0; j < pattern.length; j += 1) {
                    if (text[i + j] !== pattern[j]) {
                        ok = false;
                        break;
                    }
                }
                if (ok) hits.push(i);
            }
            return hits;
        };
        const cases: Array<[string, string]> = [
            ["ababcabababcab", "ababcab"],
            ["aaaaa", "aa"],
            ["mississippi", "issi"],
            ["abc", "abcd"],
            ["xyz", "y"],
        ];
        for (const [text, pattern] of cases) {
            const frames = [...knuthMorrisPratt.run({ text, pattern })];
            expect(frames[frames.length - 1]!.meta["matches"]).toBe(brute(text, pattern).length);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = knuthMorrisPratt.run(knuthMorrisPratt.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
