/**
 * palindromic-factorization.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./palindromic-factorization";
import type { VisualFrame } from "@/types";

/** Independent oracle: BFS over cut positions, edges are palindromic substrings. */
function minParts(text: string): number {
    const n = text.length;
    const dist = new Array<number>(n + 1).fill(Infinity);
    dist[0] = 0;
    for (let i = 0; i < n; i += 1) {
        if (!Number.isFinite(dist[i])) continue;
        for (let j = i + 1; j <= n; j += 1) {
            const piece = text.slice(i, j);
            if (piece === piece.split("").reverse().join("")) {
                dist[j] = Math.min(dist[j] as number, (dist[i] as number) + 1);
            }
        }
    }
    return dist[n] as number;
}

describe("Palindromic Factorization", () => {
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

    it("reports the minimum number of palindromic parts", () => {
        for (const text of ["ababa", "abcba", "aabbaa", "abcd", "aaaa", "abacaba", "a"]) {
            const frames = [...mod.run({ text })];
            const parts = (frames[frames.length - 1] as VisualFrame).meta["parts"] as string[];
            expect(parts.join(""), text).toBe(text);
            expect(parts.length, text).toBe(minParts(text));
        }
    });
});
