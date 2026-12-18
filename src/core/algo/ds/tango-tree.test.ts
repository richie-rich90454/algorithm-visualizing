import { describe, expect, it } from "vitest";
import mod from "./tango-tree";

describe("Tango Tree", () => {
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

    it("agrees with a sorted array on rank and membership", () => {
        const input = mod.defaultInput as { keys: number[]; search: number };
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.meta.found).toBe(input.keys.includes(input.search));
        expect(last.meta.rank).toBe(input.keys.filter((key) => key < input.search).length);
    });
});
