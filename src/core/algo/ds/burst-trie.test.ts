import { describe, expect, it } from "vitest";
import mod from "./burst-trie";

describe("Burst Trie", () => {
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

    it("reports membership independently of the stored set", () => {
        const run = (search: string) =>
            [...mod.run({ words: ["car", "cat"], search })]
                .map((frame) => frame.description)
                .join("\n");
        expect(run("cat")).toContain('Search "cat": found.');
        expect(run("cap")).toContain('Search "cap": absent.');
    });
});
