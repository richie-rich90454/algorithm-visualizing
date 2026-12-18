/**
 * aho-corasick.test.ts – Naive multi-pattern search oracle.
 */

import { describe, expect, it } from "vitest";
import ahoCorasick from "./aho-corasick";

/** Count every (overlapping) occurrence of every pattern by direct scanning. */
function naiveMatches(text: string, patterns: string[]): number {
    let count = 0;
    for (const pattern of patterns) {
        if (pattern.length === 0) continue;
        for (let i = 0; i + pattern.length <= text.length; i += 1) {
            if (text.startsWith(pattern, i)) count += 1;
        }
    }
    return count;
}

function finalMatches(input: unknown): number {
    const frames = [...ahoCorasick.run(input)];
    return frames[frames.length - 1]!.meta.matches as number;
}

describe("AhoCorasick", () => {
    it("yields at least one frame", () => {
        const generator = ahoCorasick.run(ahoCorasick.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = ahoCorasick.run(ahoCorasick.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports exactly the occurrences a naive scan finds", () => {
        const inputs = [
            ahoCorasick.defaultInput,
            { text: "shexhers", patterns: ["he", "she", "hers"] },
            { text: "aaaa", patterns: ["a", "aa", "aaa"] },
            { text: "abababa", patterns: ["aba", "bab", "xyz"] },
            { text: "a😀ba😀", patterns: ["😀b", "a😀"] },
        ] as Array<{ text: string; patterns: string[] }>;
        for (const input of inputs) {
            expect(finalMatches(input)).toBe(naiveMatches(input.text, input.patterns));
        }
    });
});
