/**
 * double-array-trie.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./double-array-trie";

describe("DoubleArrayTrie", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("answers lookups by exact key membership", () => {
        const keys = (mod.defaultInput as { keys: string[] }).keys;
        for (const lookup of [...keys, "cab"]) {
            const frames = [...mod.run({ keys, lookup })];
            const last = frames[frames.length - 1]!;
            expect(last.description.includes("found")).toBe(keys.includes(lookup));
        }
    });
});
