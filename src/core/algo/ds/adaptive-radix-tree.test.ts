import { describe, expect, it } from "vitest";
import mod from "./adaptive-radix-tree";

describe("Adaptive Radix Tree", () => {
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

    it("reports membership independently of the module set", () => {
        const words = ["car", "cat", "dog", "dot"];
        const run = (search: string) =>
            [...mod.run({ words, search })].map((frame) => frame.description).join("\n");
        for (const search of words) expect(run(search)).toContain(`Search "${search}": found`);
        expect(run("cap")).toContain('Search "cap": absent');
        expect(run("")).toContain('Search "": absent');
        expect(run("__zz__")).toContain('Search "__zz__": absent');
    });
});
