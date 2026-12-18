import { describe, expect, it } from "vitest";
import mod from "./tree-vertex-cover-dp";

/** Independent oracle: smallest subset touching every edge, by brute force. */
function bruteCover(parentMap: Record<string, string | null>, ids: string[]): number {
    const edges = Object.entries(parentMap).filter(([, p]) => p !== null) as Array<
        [string, string]
    >;
    for (let size = 0; size <= ids.length; size += 1) {
        for (let mask = 0; mask < 1 << ids.length; mask += 1) {
            if (mask.toString(2).replace(/0/g, "").length !== size) continue;
            const picked = new Set(ids.filter((_, i) => (mask >> i) & 1));
            if (edges.every(([c, p]) => picked.has(c) || picked.has(p))) return size;
        }
    }
    return ids.length;
}

describe("TreeVertexCoverDp", () => {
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
    it("matches a brute-force minimum vertex cover", () => {
        const input = mod.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const frames = [...mod.run(input)];
        expect(frames.at(-1)?.meta.cover).toBe(bruteCover(input.parentMap, input.ids));
        expect(frames.at(-1)?.meta.cover).toBe(2);
    });
});
