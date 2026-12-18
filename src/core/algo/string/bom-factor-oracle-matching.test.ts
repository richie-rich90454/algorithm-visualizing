/**
 * bom-factor-oracle-matching.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./bom-factor-oracle-matching";

describe("BOM Matching", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("reports exactly the overlapping occurrences", () => {
        for (const [text, pattern] of [
            ["aaaaa", "aaa"],
            ["ababcab", "abc"],
            ["banana", "ana"],
            ["xyz", "q"],
        ] as Array<[string, string]>) {
            const expected: number[] = [];
            for (let i = 0; i + pattern.length <= text.length; i += 1) {
                if (text.slice(i, i + pattern.length) === pattern) expected.push(i);
            }
            const frames = [...mod.run({ text, pattern })];
            expect(frames[frames.length - 1]!.meta.matches).toEqual(expected);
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
