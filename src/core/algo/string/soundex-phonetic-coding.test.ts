/**
 * soundex-phonetic-coding.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./soundex-phonetic-coding";

describe("Soundex", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("matches hand-computed Soundex codes", () => {
        const expected: Record<string, string> = {
            Euler: "E460",
            Robert: "R163",
            Rupert: "R163",
            Ashcraft: "A261",
            Tymczak: "T522",
            Pfister: "P236",
            Honeyman: "H555",
        };
        for (const [word, code] of Object.entries(expected)) {
            const frames = [...mod.run({ word })];
            expect(frames[frames.length - 1]?.meta["code"]).toBe(code);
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
