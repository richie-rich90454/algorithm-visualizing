/**
 * bndm-dawg-matching.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./bndm-dawg-matching";

/** Independent oracle: every start where the pattern occurs literally. */
function brute(text: string, pattern: string): number[] {
    const out: number[] = [];
    for (let i = 0; i + pattern.length <= text.length; i += 1) {
        if (text.slice(i, i + pattern.length) === pattern) out.push(i);
    }
    return out;
}

describe("BNDM", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("finds exactly the brute-force occurrences", () => {
        const cases: Array<[string, string]> = [
            ["ababcab", "cab"],
            ["abababab", "aba"],
            ["aaaaaa", "aaa"],
            ["abcabcxyz", "abc"],
            ["mississippi", "issi"],
            ["hello", "world"],
            ["aaaaaaaaaaaaaaaaaaaaaaaaaaaa", "aaa"],
        ];
        for (const [text, pattern] of cases) {
            const frames = [...mod.run({ text, pattern })];
            const last = frames[frames.length - 1]!;
            expect(last.meta.matches, `${text}/${pattern}`).toEqual(brute(text, pattern));
        }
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
});
