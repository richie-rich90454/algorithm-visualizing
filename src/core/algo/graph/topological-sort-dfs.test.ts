/**
 * topological-sort-dfs.test.ts – Minimum viable test for Topological Sort (DFS).
 */

import { describe, expect, it } from "vitest";
import topologicalSortDfs from "./topological-sort-dfs";

describe("TopologicalSortDfs", () => {
    it("yields at least one frame", () => {
        const generator = topologicalSortDfs.run(topologicalSortDfs.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = topologicalSortDfs.run(topologicalSortDfs.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("orders the acyclic default input completely", () => {
        const graph = (topologicalSortDfs.defaultInput as { graph: Record<string, string[]> })
            .graph;
        const frames = [...topologicalSortDfs.run(topologicalSortDfs.defaultInput)];
        const last = frames.at(-1) as (typeof frames)[number];
        expect(last.meta["hasCycle"]).toBe(false);
        expect(last.meta["outputSize"]).toBe(Object.keys(graph).length);
    });
});
