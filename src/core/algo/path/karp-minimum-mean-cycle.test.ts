/**
 * karp-minimum-mean-cycle.test.ts – Frame shape plus an exhaustive cycle oracle.
 */

import { describe, expect, it } from "vitest";
import karpMinimumMeanCycle from "./karp-minimum-mean-cycle";

type Weighted = Record<string, Array<[string, number]>>;

/** Independent reference: minimum mean weight over all simple cycles. */
function bruteMinMean(graph: Weighted, vertices: string[]): number {
    let best = Infinity;
    const order = new Map(vertices.map((vertex, i) => [vertex, i]));
    for (const start of vertices) {
        const walk = (vertex: string, seen: Set<string>, cost: number, edges: number): void => {
            for (const [to, weight] of graph[vertex] ?? []) {
                if (to === start) {
                    best = Math.min(best, (cost + weight) / (edges + 1));
                } else if (!seen.has(to) && (order.get(to) ?? -1) >= (order.get(start) ?? 0)) {
                    seen.add(to);
                    walk(to, seen, cost + weight, edges + 1);
                    seen.delete(to);
                }
            }
        };
        walk(start, new Set([start]), 0, 0);
    }
    return best;
}

describe("KarpMinimumMeanCycle", () => {
    it("yields at least one frame", () => {
        const generator = karpMinimumMeanCycle.run(karpMinimumMeanCycle.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = karpMinimumMeanCycle.run(karpMinimumMeanCycle.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches exhaustive simple-cycle enumeration", () => {
        const input = karpMinimumMeanCycle.defaultInput as {
            graph: Weighted;
            vertices: string[];
        };
        const final = [...karpMinimumMeanCycle.run(input)].at(-1);
        const expected = bruteMinMean(input.graph, input.vertices);
        expect(Number(final?.meta.minMean)).toBeCloseTo(expected, 9);
    });
});
