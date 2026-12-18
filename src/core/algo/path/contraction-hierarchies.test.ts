/**
 * contraction-hierarchies.test.ts – Dijkstra oracle, frames, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./contraction-hierarchies";

interface Input {
    graph: Record<string, Array<[string, number]>>;
    start?: string;
    target?: string;
}

/** Independent reference: unrestricted Dijkstra on the original graph. */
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

describe("Contraction Hierarchies", () => {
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

    it("preserves shortest distances on the default graph", () => {
        const input = mod.defaultInput as Input;
        expect(finalMeta(input).distance).toBe(dijkstra(input));
        expect(finalMeta(input).distance).toBe(4);
    });

    it("preserves shortest distances on a larger graph (no frame cap break)", () => {
        const input: Input = {
            graph: {
                A: [
                    ["B", 1],
                    ["C", 6],
                ],
                B: [
                    ["C", 2],
                    ["D", 7],
                ],
                C: [
                    ["D", 1],
                    ["E", 5],
                ],
                D: [["E", 1]],
                E: [],
            },
            start: "A",
            target: "E",
        };
        expect(finalMeta(input).distance).toBe(dijkstra(input));
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
