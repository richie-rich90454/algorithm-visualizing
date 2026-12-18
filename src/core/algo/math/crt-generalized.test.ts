/**
 * crt-generalized.test.ts – Minimum viable test for CRT (generalized).
 */

import { describe, expect, it } from "vitest";
import crtGeneralized from "./crt-generalized";

describe("CrtGeneralized", () => {
    it("yields at least one frame", () => {
        const generator = crtGeneralized.run(crtGeneralized.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = crtGeneralized.run(crtGeneralized.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("returns a residue that satisfies every congruence", () => {
        const cases = [
            { remainders: [2, 4, 1], moduli: [4, 6, 3] },
            { remainders: [1, 1, 1], moduli: [2, 3, 5] },
            { remainders: [3, 0], moduli: [5, 7] },
        ];
        for (const c of cases) {
            const frames = [...crtGeneralized.run(c)];
            const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
            const x = Number(meta["solution"]);
            c.moduli.forEach((m, i) => {
                expect((((x - c.remainders[i]!) % m) + m) % m).toBe(0);
            });
        }
    });
    it("detects an inconsistent system", () => {
        const frames = [...crtGeneralized.run({ remainders: [0, 1], moduli: [2, 4] })];
        const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
        expect(meta["inconsistent"]).toBe(true);
    });
});
