import { describe, expect, it } from "vitest";
import treeKDominatingSet from "./tree-k-dominating-set";

describe("TreeKDominatingSet", () => {
    it("yields at least one frame", () => {
        const generator = treeKDominatingSet.run(treeKDominatingSet.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeKDominatingSet.run(treeKDominatingSet.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("returns the minimum k-dominating set size", () => {
        const input = treeKDominatingSet.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
            k: number;
        };
        const adjacency = new Map<string, string[]>(input.ids.map((id) => [id, []]));
        for (const id of input.ids) {
            const parent = input.parentMap[id] ?? null;
            if (parent !== null && adjacency.has(parent)) {
                adjacency.get(id)?.push(parent);
                adjacency.get(parent)?.push(id);
            }
        }
        const distance = new Map<string, Map<string, number>>();
        for (const source of input.ids) {
            const row = new Map<string, number>([[source, 0]]);
            const queue = [source];
            for (let q = 0; q < queue.length; q += 1) {
                const u = queue[q] as string;
                for (const v of adjacency.get(u) ?? []) {
                    if (!row.has(v)) {
                        row.set(v, (row.get(u) as number) + 1);
                        queue.push(v);
                    }
                }
            }
            distance.set(source, row);
        }
        let best = input.ids.length;
        for (let mask = 0; mask < 1 << input.ids.length; mask += 1) {
            const chosen = input.ids.filter((_, i) => (mask >> i) & 1);
            if (chosen.length >= best) continue;
            const covers = input.ids.every((v) =>
                chosen.some((c) => (distance.get(c)?.get(v) ?? Infinity) <= input.k),
            );
            if (covers) best = chosen.length;
        }
        const last = [...treeKDominatingSet.run(input)].at(-1)!;
        expect(last.meta["minSize"]).toBe(best);
    });
});
