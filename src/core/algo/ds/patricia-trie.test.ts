import { describe, expect, it } from "vitest";
import mod from "./patricia-trie";

describe("Patricia Trie", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const first = g.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of g) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("answers the query by exact membership", () => {
        const input = mod.defaultInput as { words: string[]; search: string };
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.meta.hit).toBe(new Set(input.words.slice(0, 6)).has(input.search));
    });
});
