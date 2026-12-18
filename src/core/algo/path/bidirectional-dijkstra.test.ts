/**
 * bidirectional-dijkstra.test.ts – Directed Dijkstra oracle, frames, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./bidirectional-dijkstra";

interface Input {
    graph: Record<string, Array<[string, number]>>;
    start?: string;
    target?: string;
}

/** Independent reference: plain one-sided Dijkstra on the directed graph. */
function dijkstra(input: Input): number {
    const graph = input.graph;
    const start = input.start ?? Object.keys(graph)[0] ?? "";
    const target = input.target ?? "D";
    const dist = new Map<string, number>();
    for (const v of Object.keys(graph)) dist.set(v, Infinity);
    for (const pairs of Object.values(graph))
        for (const [v] of pairs) if (!dist.has(v)) dist.set(v, Infinity);
    dist.set(start, 0);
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
        for (const [v, w] of graph[u] ?? []) {
            dist.set(v, Math.min(dist.get(v) ?? Infinity, best + w));
        }
    }
    return dist.get(target) ?? Infinity;
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("Bidirectional Dijkstra", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a one-sided Dijkstra on the default graph", () => {
        const input = mod.defaultInput as Input;
        expect(finalMeta(input).distance).toBe(dijkstra(input));
    });

    it("matches Dijkstra on an asymmetric directed graph", () => {
        const input: Input = {
            graph: {
                A: [
                    ["B", 2],
                    ["T", 10],
                ],
                B: [["T", 3]],
                T: [],
            },
            start: "A",
            target: "T",
        };
        expect(finalMeta(input).distance).toBe(5);
        expect(finalMeta(input).distance).toBe(dijkstra(input));
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
