import { describe, expect, it } from "vitest";
import mod from "./tree-traversals";
describe("TreeTraversals", () => {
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
    it("matches hand-computed traversal orders", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        expect(last?.meta).toMatchObject({
            preorder: ["A", "B", "D", "E", "C"],
            postorder: ["D", "E", "B", "C", "A"],
            level: ["A", "B", "C", "D", "E"],
        });
    });
});
