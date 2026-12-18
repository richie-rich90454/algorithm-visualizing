/**
 * spfa.test.ts – Bellman-Ford oracle, negative-cycle detection, termination.
 */

import { describe, expect, it } from "vitest";
import spfa from "./spfa";

type WAdj = Record<string, Array<[string, number]>>;

/** Independent Bellman-Ford oracle for the shortest distance. */
function bellmanFord(graph: WAdj, start: string, target: string): number {
    const labels = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((vs) => vs.map(([v]) => v)),
        ]),
    ];
    const dist = new Map<string, number>(labels.map((v) => [v, Infinity]));
    dist.set(start, 0);
    for (let pass = 0; pass < labels.length - 1; pass += 1) {
        let changed = false;
        for (const [u, list] of Object.entries(graph)) {
            for (const [v, w] of list) {
                const du = dist.get(u) ?? Infinity;
                if (du + w < (dist.get(v) ?? Infinity)) {
                    dist.set(v, du + w);
                    changed = true;
                }
            }
        }
        if (!changed) break;
    }
    return dist.get(target) ?? Infinity;
}

describe("SPFA", () => {
    it("matches a Bellman-Ford oracle on the default graph", () => {
        const input = spfa.defaultInput as { graph: WAdj; start: string; target: string };
        const frames = [...spfa.run(input)];
        expect(Number(frames.at(-1)?.meta.distance)).toBe(
            bellmanFord(input.graph, input.start, input.target),
        );
    });

    it("detects a reachable negative cycle", () => {
        const graph: WAdj = { A: [["B", 1]], B: [["C", -3]], C: [["B", 1]], D: [] };
        const frames = [...spfa.run({ graph, start: "A", target: "D" })];
        expect(frames.at(-1)?.meta.negativeCycle).toBe(true);
    });

    it("yields at least one frame", () => {
        const generator = spfa.run(spfa.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = spfa.run(spfa.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
