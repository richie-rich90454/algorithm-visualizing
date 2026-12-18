/**
 * ll1-table-parsing.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./ll1-table-parsing";

describe("LL(1) Parsing", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("accepts the valid default input and rejects a malformed one", () => {
        const good = [...mod.run({ input: "a+a" })];
        expect(good[good.length - 1]?.meta["accept"]).toBe(true);
        const bad = [...mod.run({ input: "a+" })];
        expect(bad[bad.length - 1]?.meta["accept"]).toBe(false);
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
