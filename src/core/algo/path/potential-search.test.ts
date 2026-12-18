/**
 * potential-search.test.ts - Dijkstra oracle for three bounds, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./potential-search";

type Graph = Record<string, Array<[string, number]>>;

function dijkstra(graph: Graph, start: string, target: string): number {
    const dist = new Map<string, number>();
    for (const key of Object.keys(graph)) {
        dist.set(key, Infinity);
    }
    dist.set(start, 0);
    const queue: Array<[number, string]> = [[0, start]];
    while (queue.length > 0) {
        queue.sort((a, b) => a[0] - b[0]);
        const [d, u] = queue.shift() as [number, string];
        if (d > (dist.get(u) ?? Infinity)) {
            continue;
        }
        if (u === target) {
            return d;
        }
        for (const [v, w] of graph[u] ?? []) {
            const candidate = d + w;
            if (candidate < (dist.get(v) ?? Infinity)) {
                dist.set(v, candidate);
                queue.push([candidate, v]);
            }
        }
    }
    return dist.get(target) ?? Infinity;
}

describe("Potential Search", () => {
    const input = mod.defaultInput as {
        graph: Graph;
        start: string;
        target: string;
        bound: number;
    };
    const optimal = dijkstra(input.graph, input.start, input.target);

    it("returns the optimum when the bound equals the optimum", () => {
        const frames = [...mod.run({ ...input, bound: optimal })];
        const last = frames[frames.length - 1];
        expect(last?.meta["found"]).toBe(true);
        expect(last?.meta["cost"]).toBe(optimal);
    });

    it("reports no solution when the bound is below the optimum", () => {
        const frames = [...mod.run({ ...input, bound: optimal - 1 })];
        const last = frames[frames.length - 1];
        expect(last?.meta["found"]).toBe(false);
        expect(last?.meta["cost"]).toBe(-1);
    });

    it("returns a feasible solution for a loose bound", () => {
        const bound = optimal + 5;
        const frames = [...mod.run({ ...input, bound })];
        const last = frames[frames.length - 1];
        expect(last?.meta["found"]).toBe(true);
        const cost = last?.meta["cost"] as number;
        expect(cost).toBeGreaterThanOrEqual(optimal);
        expect(cost).toBeLessThanOrEqual(bound);
    });

    it("keeps the bound search exact with fractional edge weights", () => {
        const graph: Graph = {
            A: [
                ["B", 0.5],
                ["F", 5],
            ],
            B: [["F", 0.5]],
            F: [],
        };
        const frames = [...mod.run({ graph, start: "A", target: "F", bound: 1 })];
        const last = frames[frames.length - 1];
        expect(last?.meta["found"]).toBe(true);
        expect(last?.meta["cost"]).toBe(1);
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
