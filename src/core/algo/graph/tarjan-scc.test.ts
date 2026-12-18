/**
 * tarjan-scc.test.ts – Minimum viable test for Tarjan SCC.
 */

import { describe, expect, it } from "vitest";
import tarjanScc from "./tarjan-scc";

describe("TarjanScc", () => {
    it("yields at least one frame", () => {
        const generator = tarjanScc.run(tarjanScc.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = tarjanScc.run(tarjanScc.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a mutual-reachability oracle for the SCC count", () => {
        const graph = (tarjanScc.defaultInput as { graph: Record<string, string[]> }).graph;
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
        const reach = (adjacency: Record<string, string[]>, start: string): Set<string> => {
            const seen = new Set<string>([start]);
            const stack = [start];
            while (stack.length > 0) {
                const u = stack.pop() as string;
                for (const v of adjacency[u] ?? []) {
                    if (!seen.has(v)) {
                        seen.add(v);
                        stack.push(v);
                    }
                }
            }
            return seen;
        };
        const reverse: Record<string, string[]> = {};
        for (const label of labels) reverse[label] = [];
        for (const [u, vs] of Object.entries(graph)) {
            for (const v of vs) reverse[v]?.push(u);
        }
        const forward = new Map(labels.map((label) => [label, reach(graph, label)]));
        const backward = new Map(labels.map((label) => [label, reach(reverse, label)]));
        const assigned = new Set<string>();
        let groups = 0;
        for (const v of labels) {
            if (assigned.has(v)) continue;
            groups += 1;
            for (const w of labels) {
                if (forward.get(v)?.has(w) && backward.get(v)?.has(w)) assigned.add(w);
            }
        }
        const frames = [...tarjanScc.run(tarjanScc.defaultInput)];
        expect(frames.at(-1)?.meta["components"]).toBe(groups);
    });
});
