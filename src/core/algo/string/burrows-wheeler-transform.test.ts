/**
 * burrows-wheeler-transform.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./burrows-wheeler-transform";

describe("Burrows-Wheeler", () => {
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

    it("matches an independent sorted-rotations BWT and primary index", () => {
        const text = "mississippi";
        const s = `${text}$`;
        const rotations = Array.from({ length: s.length }, (_, i) => s.slice(i) + s.slice(0, i));
        const sorted = [...rotations].sort();
        const expectedBwt = sorted.map((r) => r[r.length - 1]).join("");
        const expectedPrimary = sorted.indexOf(s);
        const frames = [...mod.run({ text })];
        const last = frames[frames.length - 1]!;
        expect(last.meta["bwt"]).toBe(expectedBwt);
        expect(last.meta["primary"]).toBe(expectedPrimary);
    });
});
