/**
 * tree-center.test.ts – Minimum viable test for Tree Center.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import treeCenter from "./tree-center";

describe("TreeCenter", () => {
    it("yields at least one frame", () => {
        const generator = treeCenter.run(treeCenter.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches the brute-force center by eccentricity", () => {
        const input = treeCenter.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const adjacency = new Map<string, string[]>(input.ids.map((id) => [id, []]));
        for (const [child, parent] of Object.entries(input.parentMap)) {
            if (!parent) continue;
            adjacency.get(child)?.push(parent);
            adjacency.get(parent)?.push(child);
        }
        const eccentricity = (start: string): number => {
            const dist = new Map<string, number>([[start, 0]]);
            const queue = [start];
            while (queue.length > 0) {
                const node = queue.shift()!;
                for (const neighbor of adjacency.get(node) ?? []) {
                    if (!dist.has(neighbor)) {
                        dist.set(neighbor, (dist.get(node) ?? 0) + 1);
                        queue.push(neighbor);
                    }
                }
            }
            return Math.max(...dist.values());
        };
        const distances = input.ids.map((id) => eccentricity(id));
        const best = Math.min(...distances);
        const expected = input.ids.filter((_, i) => distances[i] === best).sort();
        let last: VisualFrame | undefined;
        for (const frame of treeCenter.run(treeCenter.defaultInput)) last = frame;
        const centers = (last?.meta["centers"] as string[]).slice().sort();
        expect(centers).toEqual(expected);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeCenter.run(treeCenter.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
