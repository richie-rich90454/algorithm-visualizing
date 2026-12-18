/**
 * rabin-karp-single.test.ts – Minimum viable test for Rabin-Karp (Single).
 */

import { describe, expect, it } from "vitest";
import rabinKarpSingle from "./rabin-karp-single";

describe("RabinKarpSingle", () => {
    it("yields at least one frame", () => {
        const generator = rabinKarpSingle.run(rabinKarpSingle.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = rabinKarpSingle.run(rabinKarpSingle.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports every match of an overlapping pattern", () => {
        const list = [...rabinKarpSingle.run({ text: "aaaa", pattern: "aa" })];
        const final = list[list.length - 1];
        expect(final?.meta.matches).toBe(3);
        expect(final?.description).toContain("0, 1, 2");
    });

    it("finds exactly the occurrences a naive search finds", () => {
        const cases: Array<[string, string]> = [
            ["ababcabababcab", "ababcab"],
            ["aaaa", "aa"],
            ["abc", "z"],
            ["😀a😀a", "😀a"],
            ["hello", ""],
        ];
        for (const [text, pattern] of cases) {
            const list = [...rabinKarpSingle.run({ text, pattern })];
            const expected: number[] = [];
            for (let i = 0; pattern.length > 0 && i + pattern.length <= text.length; i += 1) {
                if (text.slice(i, i + pattern.length) === pattern) expected.push(i);
            }
            expect(list[list.length - 1]?.meta.matches, `${text}/${pattern}`).toBe(expected.length);
        }
    });
});
