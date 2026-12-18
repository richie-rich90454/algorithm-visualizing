/**
 * y-fast-trie.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./y-fast-trie";

describe("YFastTrie", () => {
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

    it("reports the true predecessor for several queries", () => {
        const keys = (mod.defaultInput as { keys: number[] }).keys;
        for (const query of [0, 2, 6, 12, 20]) {
            const last = [...mod.run({ keys, query })].at(-1)!;
            const below = keys.filter((key) => key <= query);
            const expected = below.length > 0 ? Math.max(...below) : -1;
            expect(last.description).toBe(`predecessor(${query}) = ${expected}.`);
        }
    });
});
