/**
 * tree-diameter.test.ts – Minimum viable test for Tree Diameter.
 */

import { describe, expect, it } from "vitest";
import treeDiameter from "./tree-diameter";

describe("TreeDiameter", () => {
    it("yields at least one frame", () => {
        const generator = treeDiameter.run(treeDiameter.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeDiameter.run(treeDiameter.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the true diameter against an all-pairs oracle", () => {
        const input = treeDiameter.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const adjacency = new Map<string, string[]>(input.ids.map((id) => [id, []]));
        for (const [child, parent] of Object.entries(input.parentMap)) {
            if (!parent) continue;
            adjacency.get(child)?.push(parent);
            adjacency.get(parent)?.push(child);
        }
        let diameter = 0;
        for (const start of input.ids) {
            const dist = new Map<string, number>([[start, 0]]);
            const queue = [start];
            for (let q = 0; q < queue.length; q += 1) {
                const u = queue[q] as string;
                for (const v of adjacency.get(u) ?? []) {
                    if (!dist.has(v)) {
                        dist.set(v, (dist.get(u) as number) + 1);
                        queue.push(v);
                    }
                }
            }
            for (const d of dist.values()) diameter = Math.max(diameter, d);
        }
        const last = [...treeDiameter.run(input)].at(-1)!;
        expect(last.meta["diameter"]).toBe(diameter);
        const endpoints = last.meta["endpoints"] as string[];
        expect(adjacency.has(endpoints[0] as string)).toBe(true);
        expect(adjacency.has(endpoints[1] as string)).toBe(true);
    });
});
