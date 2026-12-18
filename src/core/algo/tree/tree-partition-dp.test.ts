import { describe, expect, it } from "vitest";
import mod from "./tree-partition-dp";
describe("TreePartitionDp", () => {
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

    it("splits a unit chain into two pieces under limit 2", () => {
        const last = [
            ...mod.run({
                parentMap: { B: "A", C: "B", D: "C" },
                ids: ["A", "B", "C", "D"],
                weight: { A: 1, B: 1, C: 1, D: 1 },
                limit: 2,
            }),
        ].at(-1)!;
        expect(last.meta["components"]).toBe(2);
    });
});
