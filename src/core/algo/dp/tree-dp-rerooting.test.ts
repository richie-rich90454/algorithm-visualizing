/**
 * tree-dp-rerooting.test.ts – Minimum viable test for Tree DP Rerooting.
 */

import { describe, expect, it } from "vitest";
import treeDpRerooting from "./tree-dp-rerooting";

describe("TreeDpRerooting", () => {
    it("yields at least one frame", () => {
        const generator = treeDpRerooting.run(treeDpRerooting.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeDpRerooting.run(treeDpRerooting.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a BFS distance-sum oracle for every root", () => {
        const input = treeDpRerooting.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const adjacency = new Map<string, string[]>(input.ids.map((id) => [id, []]));
        for (const [child, parent] of Object.entries(input.parentMap)) {
            if (!parent) continue;
            adjacency.get(parent)?.push(child);
            adjacency.get(child)?.push(parent);
        }
        const expected = input.ids
            .map((start) => {
                const dist = new Map<string, number>([[start, 0]]);
                const queue = [start];
                while (queue.length > 0) {
                    const u = queue.shift() as string;
                    for (const v of adjacency.get(u) ?? []) {
                        if (dist.has(v)) continue;
                        dist.set(v, (dist.get(u) ?? 0) + 1);
                        queue.push(v);
                    }
                }
                return [...dist.values()].reduce((a, b) => a + b, 0);
            })
            .sort((a, b) => a - b);
        const frames = [...treeDpRerooting.run(treeDpRerooting.defaultInput)];
        const reported = ((frames[frames.length - 1]?.meta["answers"] as number[]) ?? [])
            .slice()
            .sort((a, b) => a - b);
        expect(reported).toEqual(expected);
    });
});
