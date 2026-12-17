/**
 * runs-via-lyndon.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./runs-via-lyndon";

describe("Runs via Lyndon", () => {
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

    it("enumerates exactly the maximal runs", () => {
        const brute = (text: string): string[] => {
            const found = new Map<string, number>();
            for (let a = 0; a < text.length; a += 1) {
                for (let p = 1; a + 2 * p <= text.length; p += 1) {
                    if (a > 0 && text[a - 1] === text[a - 1 + p]) continue;
                    let b = a + p - 1;
                    while (b + 1 < text.length && text[b + 1] === text[b + 1 - p]) b += 1;
                    if (b - a + 1 < 2 * p) continue;
                    const key = `${a}-${b}`;
                    const prev = found.get(key);
                    if (prev === undefined || p < prev) found.set(key, p);
                }
            }
            return [...found.entries()].map(([key, p]) => `${key}:${p}`).sort();
        };
        for (const text of ["banana", "aaaa", "abababab", "abcabcabc", "mississippi", "abacaba"]) {
            const frames = [...mod.run({ text })];
            const final = frames[frames.length - 1];
            const runs = (final?.meta["runs"] as string[]) ?? [];
            expect([...runs].sort(), text).toEqual(brute(text));
        }
    });
});
