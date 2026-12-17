/**
 * kosaraju-scc.test.ts – Frame shape plus an independent reachability-based
 * SCC oracle (no DFS shared with the module).
 */

import { describe, expect, it } from "vitest";
import kosarajuScc from "./kosaraju-scc";

function referenceSccs(graph: Record<string, string[]>): string[] {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
    const reach = (start: string): Set<string> => {
        const seen = new Set<string>();
        const stack = [start];
        while (stack.length > 0) {
            const v = stack.pop() as string;
            for (const w of graph[v] ?? []) {
                if (!seen.has(w)) {
                    seen.add(w);
                    stack.push(w);
                }
            }
        }
        return seen;
    };
    const components: string[][] = [];
    const assigned = new Set<string>();
    for (const v of vertices) {
        if (assigned.has(v)) continue;
        const component = vertices.filter((u) => u === v || (reach(v).has(u) && reach(u).has(v)));
        for (const u of component) assigned.add(u);
        components.push(component);
    }
    return components.map((component) => component.sort().join(",")).sort();
}

describe("KosarajuScc", () => {
    it("yields at least one frame", () => {
        const generator = kosarajuScc.run(kosarajuScc.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches an independent reachability-based SCC decomposition", () => {
        const graph = (kosarajuScc.defaultInput as { graph: Record<string, string[]> }).graph;
        const frames = [...kosarajuScc.run(kosarajuScc.defaultInput)];
        expect(frames.at(-1)?.meta["sccs"]).toEqual(referenceSccs(graph));
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = kosarajuScc.run(kosarajuScc.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
