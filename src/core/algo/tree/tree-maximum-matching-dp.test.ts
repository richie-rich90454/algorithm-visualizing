import { describe, expect, it } from "vitest";
import mod from "./tree-maximum-matching-dp";
describe("TreeMaximumMatchingDp", () => {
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

    it("matches a brute-force maximum matching", () => {
        const input = mod.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const edges = input.ids
            .filter((id) => input.parentMap[id])
            .map((id) => [input.parentMap[id] as string, id] as [string, string]);
        let best = 0;
        for (let mask = 0; mask < 1 << edges.length; mask += 1) {
            const used = new Set<string>();
            let size = 0;
            let valid = true;
            for (let bit = 0; bit < edges.length && valid; bit += 1) {
                if (((mask >> bit) & 1) === 0) continue;
                const [u, v] = edges[bit] as [string, string];
                if (used.has(u) || used.has(v)) valid = false;
                else {
                    used.add(u);
                    used.add(v);
                    size += 1;
                }
            }
            if (valid) best = Math.max(best, size);
        }
        const last = [...mod.run(input)].at(-1)!;
        expect(last.meta["matching"]).toBe(best);
    });
});
