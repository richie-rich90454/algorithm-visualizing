/**
 * boyer-moore.test.ts – Minimum viable test for Boyer-Moore.
 */

import { describe, expect, it } from "vitest";
import boyerMoore from "./boyer-moore";

describe("BoyerMoore", () => {
    it("yields at least one frame", () => {
        const generator = boyerMoore.run(boyerMoore.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("reports exactly the brute-force occurrences", () => {
        const cases: Array<[string, string]> = [
            ["ababcabababcab", "abcab"],
            ["aaaaaaaa", "aa"],
            ["banana", "ana"],
            ["abc", ""],
            ["abc", "abcd"],
            ["mississippi", "issi"],
            ["abababab", "abab"],
        ];
        for (const [text, pattern] of cases) {
            const expected: number[] = [];
            for (let i = 0; i + pattern.length <= text.length && pattern.length > 0; i += 1) {
                if (text.slice(i, i + pattern.length) === pattern) expected.push(i);
            }
            const frames = [...boyerMoore.run({ text, pattern })];
            const last = frames[frames.length - 1]!;
            expect(last.meta.matches, `${text}/${pattern}`).toBe(expected.length);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = boyerMoore.run(boyerMoore.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
