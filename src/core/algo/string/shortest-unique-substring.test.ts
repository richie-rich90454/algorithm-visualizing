/**
 * shortest-unique-substring.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./shortest-unique-substring";

function shortestUnique(text: string): string {
    for (let len = 1; len <= text.length; len += 1) {
        const counts = new Map<string, number>();
        for (let i = 0; i + len <= text.length; i += 1) {
            const s = text.slice(i, i + len);
            counts.set(s, (counts.get(s) ?? 0) + 1);
        }
        const unique = [...counts.entries()]
            .filter(([, c]) => c === 1)
            .map(([s]) => s)
            .sort();
        if (unique.length > 0) return unique[0] as string;
    }
    return "";
}

describe("Shortest Unique Substring", () => {
    it("matches a brute-force shortest unique substring", () => {
        for (const text of ["ababc", "abcabc", "aaaa", "mississippi", "a"]) {
            const frames = [...mod.run({ text })];
            const answer = String(frames[frames.length - 1]?.meta["answer"] ?? "");
            expect(answer).toBe(shortestUnique(text));
        }
    });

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
});
