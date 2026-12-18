/**
 * jaro-winkler-similarity.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./jaro-winkler-similarity";

describe("Jaro-Winkler", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("matches the known MARTHA/MARHTA scores", () => {
        const frames = [...mod.run({ a: "MARTHA", b: "MARHTA" })];
        const final = frames[frames.length - 1]!.meta;
        expect(final["jaro"]).toBeCloseTo(17 / 18, 10);
        expect(final["winkler"]).toBeCloseTo(173 / 180, 10);
    });

    it("matches the standard DWAYNE/DUANE example and tolerates non-string input", () => {
        const frames = [...mod.run({ a: "DWAYNE", b: "DUANE" })];
        const final = frames[frames.length - 1]!.meta;
        expect(final["jaro"]).toBeCloseTo(0.8222222222, 6);
        expect(final["winkler"]).toBeCloseTo(0.84, 6);
        expect(() => [...mod.run({ a: 42, b: null })]).not.toThrow();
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
