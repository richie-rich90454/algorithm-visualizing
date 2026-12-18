/**
 * a-star.test.ts – Independent Dijkstra oracle, admissibility, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./a-star";

interface Input {
    graph: Record<string, Array<[string, number]>>;
    start: string;
    target: string;
    heuristic?: Record<string, number>;
}

/** Independent reference: plain Dijkstra without any heuristic. */
function dijkstra(input: Input): number {
    const dist = new Map<string, number>(Object.keys(input.graph).map((v) => [v, Infinity]));
    dist.set(input.start, 0);
    const done = new Set<string>();
    for (;;) {
        let u: string | null = null;
        let best = Infinity;
        for (const [v, d] of dist) {
            if (!done.has(v) && d < best) {
                best = d;
                u = v;
            }
        }
        if (u === null) break;
        done.add(u);
        for (const [v, w] of input.graph[u] ?? []) {
            dist.set(v, Math.min(dist.get(v) ?? Infinity, best + w));
        }
    }
    return dist.get(input.target) ?? Infinity;
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("A*", () => {
    it("matches Dijkstra on the default graph", () => {
        const input = mod.defaultInput as Input;
        expect(finalMeta(input).distance).toBe(dijkstra(input));
    });
    it("matches Dijkstra on a custom graph where a stale heuristic would mislead", () => {
        const input: Input = {
            graph: {
                A: [
                    ["B", 5],
                    ["F", 6],
                ],
                B: [["F", 0.5]],
                F: [],
            },
            start: "A",
            target: "F",
        };
        expect(finalMeta(input).distance).toBe(5.5);
        expect(finalMeta(input).distance).toBe(dijkstra(input));
    });
    it("respects a caller-supplied admissible heuristic", () => {
        const input: Input = {
            graph: {
                A: [
                    ["B", 2],
                    ["C", 5],
                ],
                B: [["C", 2]],
                C: [],
            },
            start: "A",
            target: "C",
            heuristic: { A: 3, B: 2, C: 0 },
        };
        expect(finalMeta(input).distance).toBe(dijkstra(input));
        expect(finalMeta(input).distance).toBe(4);
    });
    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
