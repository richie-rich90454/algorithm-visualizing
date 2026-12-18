import { describe, expect, it } from "vitest";
import mod from "./tree-pattern-matching";
describe("TreePatternMatching", () => {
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

    it("requires the labels to agree at the matched root", () => {
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.meta["match"]).toBe("B");
        const absent = [
            ...mod.run({
                text: { parentMap: { B: "A" }, ids: ["A", "B"] },
                pattern: { parentMap: {}, ids: ["Z"] },
            }),
        ].at(-1)!;
        expect(absent.meta["match"]).toBe("none");
    });
});
