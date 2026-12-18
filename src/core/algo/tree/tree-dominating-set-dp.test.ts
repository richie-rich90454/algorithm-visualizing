import { describe, expect, it } from "vitest";
import mod from "./tree-dominating-set-dp";
describe("TreeDominatingSetDp", () => {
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

    it("returns the true minimum dominating set, even when the best vertex is late", () => {
        const input = {
            parentMap: { A: "E", B: "E", C: "E", D: "E", F: "E" },
            ids: ["A", "B", "C", "D", "E", "F"],
        };
        const last = [...mod.run(input)].at(-1)!;
        expect(last.meta["size"]).toBe(1);
        expect(last.meta["set"]).toEqual(["E"]);
    });
});
