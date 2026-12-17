import { describe, expect, it } from "vitest";
import mod from "./prufer-encode";
describe("PruferEncode", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray(f.value?.entities)).toBe(true);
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
    it("encodes the default tree as the hand-derived code [1,3]", () => {
        const final = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(final.meta["code"]).toEqual(["1", "3"]);
    });
});
