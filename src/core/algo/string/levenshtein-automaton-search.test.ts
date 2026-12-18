/**
 * levenshtein-automaton-search.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./levenshtein-automaton-search";

describe("Levenshtein Automaton", () => {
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

    it("accepts exactly the words within k edits", () => {
        const frames = [
            ...mod.run({
                pattern: "apple",
                words: ["apple", "apply", "ape", "apples", "banana"],
                k: 1,
            }),
        ];
        expect(frames[frames.length - 1]!.meta["hits"]).toEqual(["apple:0", "apply:1", "apples:1"]);
    });
});
