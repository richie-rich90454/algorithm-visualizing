/**
 * lr0-shift-reduce-parsing.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./lr0-shift-reduce-parsing";

describe("LR(0) Parsing", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("accepts every nonempty run of 'a' and rejects other input", () => {
        for (const input of ["a", "aaa", "aaaaa"]) {
            const frames = [...mod.run({ input })];
            expect(frames[frames.length - 1]?.meta["accept"]).toBe(true);
        }
        for (const input of ["", "aab", "ba"]) {
            const frames = [...mod.run({ input })];
            expect(frames[frames.length - 1]?.meta["accept"]).toBe(false);
        }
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
