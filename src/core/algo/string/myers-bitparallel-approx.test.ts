/**
 * myers-bitparallel-approx.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./myers-bitparallel-approx";

describe("Myers Bit-Parallel Approx", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("reports every matching window, not just the first few frames", () => {
        const text = "a".repeat(20);
        const frames = [...mod.run({ text, pattern: "a", k: 1 })];
        const meta = frames[frames.length - 1]?.meta as { matches: number[] };
        expect(meta.matches).toEqual(Array.from({ length: 20 }, (_, i) => i));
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
