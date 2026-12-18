/**
 * sam-occurrence-queries.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./sam-occurrence-queries";

describe("SAM Occurrences", () => {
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

    it("counts every occurrence and reports absence", () => {
        const count = (text: string, pattern: string): number => {
            const list = [...mod.run({ text, pattern })];
            return Number(list[list.length - 1]?.meta.count);
        };
        expect(count("ababa", "aba")).toBe(2);
        expect(count("aaaa", "aa")).toBe(3);
        expect(count("abc", "xyz")).toBe(0);
    });

    it("agrees with a naive search on random inputs", () => {
        let seed = 424242;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 50; trial += 1) {
            const text = Array.from({ length: rand() % 12 }, () => "ab"[rand() % 2]).join("");
            const pattern = Array.from({ length: 1 + (rand() % 4) }, () => "ab"[rand() % 2]).join(
                "",
            );
            let expected = 0;
            for (let i = 0; i + pattern.length <= text.length; i += 1) {
                if (text.slice(i, i + pattern.length) === pattern) expected += 1;
            }
            const frames = [...mod.run({ text, pattern })];
            expect(Number(frames[frames.length - 1]?.meta.count), `${text}/${pattern}`).toBe(
                expected,
            );
        }
    });
});
