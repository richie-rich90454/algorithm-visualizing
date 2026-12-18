import { describe, expect, it } from "vitest";
import mod from "./roaring-bitmap";

describe("Roaring Bitmap", () => {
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

    it("matches a plain Set oracle for membership and cardinality", () => {
        const input = mod.defaultInput as { values: number[]; query: number };
        const last = [...mod.run(input)].at(-1)!;
        const set = new Set(input.values);
        expect(last.meta.size).toBe(set.size);
        expect(last.meta.hit).toBe(set.has(input.query));
    });
});
