import { describe, expect, it } from "vitest";
import mod from "./prufer-decode";
describe("PruferDecode", () => {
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
    it("decodes code [1,3] into the tree a manual encode produces", () => {
        const final = [...mod.run(mod.defaultInput)].at(-1)!;
        const pairs = final.edges
            .map((e) => [e.sourceId.slice(5), e.targetId.slice(5)].sort().join("-"))
            .sort();
        expect(pairs).toEqual(["1-2", "1-3", "3-4"]);
    });
    it("decodes a long code completely instead of truncating at the frame cap", () => {
        const labels = Array.from({ length: 16 }, (_, i) => String.fromCharCode(97 + i));
        const code = labels.slice(1, -1);
        const final = [...mod.run({ code, labels })].at(-1)!;
        const pairs = final.edges
            .map((e) => [e.sourceId.slice(5), e.targetId.slice(5)].sort().join("-"))
            .sort();
        // Decoding the path's code must rebuild the path a-b-...-p.
        const expected = labels
            .slice(0, -1)
            .map((id, i) => [id, labels[i + 1]!].sort().join("-"))
            .sort();
        expect(pairs).toEqual(expected);
    });
});
