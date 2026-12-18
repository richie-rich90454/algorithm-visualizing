import { describe, expect, it } from "vitest";
import treePerfectMatchingGreedy from "./tree-perfect-matching-greedy";

describe("TreePerfectMatchingGreedy", () => {
    it("yields at least one frame", () => {
        const generator = treePerfectMatchingGreedy.run(treePerfectMatchingGreedy.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treePerfectMatchingGreedy.run(treePerfectMatchingGreedy.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("the greedy matching is maximum", () => {
        const input = treePerfectMatchingGreedy.defaultInput as {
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
        const last = [...treePerfectMatchingGreedy.run(input)].at(-1)!;
        expect(last.meta["matchingSize"]).toBe(best);
    });
});
