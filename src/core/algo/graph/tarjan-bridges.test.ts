/**
 * tarjan-bridges.test.ts – Minimum viable test for Tarjan Bridges.
 */

import { describe, expect, it } from "vitest";
import tarjanBridges from "./tarjan-bridges";

describe("TarjanBridges", () => {
    it("yields at least one frame", () => {
        const generator = tarjanBridges.run(tarjanBridges.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = tarjanBridges.run(tarjanBridges.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a brute-force bridge count", () => {
        const graph = (tarjanBridges.defaultInput as { graph: Record<string, string[]> }).graph;
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
        const components = (skip: string | null): number => {
            const seen = new Set<string>();
            let count = 0;
            for (const start of labels) {
                if (seen.has(start)) continue;
                count += 1;
                const queue = [start];
                seen.add(start);
                while (queue.length > 0) {
                    const u = queue.shift() as string;
                    for (const v of graph[u] ?? []) {
                        const key = [u, v].sort().join("|");
                        if (key === skip || seen.has(v)) continue;
                        seen.add(v);
                        queue.push(v);
                    }
                }
            }
            return count;
        };
        const base = components(null);
        const pairs = new Set<string>();
        for (const [u, vs] of Object.entries(graph)) {
            for (const v of vs) pairs.add([u, v].sort().join("|"));
        }
        const expected = [...pairs].filter((key) => components(key) > base).length;
        const frames = [...tarjanBridges.run(tarjanBridges.defaultInput)];
        expect(frames.at(-1)?.meta["bridges"]).toBe(expected);
    });

    it("treats a parallel edge as an alternate route, not a bridge", () => {
        const frames = [
            ...tarjanBridges.run({ graph: { A: ["B", "B"], B: ["A", "A"] } }),
        ] as Array<{ meta: Record<string, unknown> }>;
        expect(frames.at(-1)?.meta["bridges"]).toBe(0);
    });
});
