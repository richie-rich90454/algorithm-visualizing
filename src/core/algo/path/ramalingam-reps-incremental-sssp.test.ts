/**
 * ramalingam-reps-incremental-sssp.test.ts – Full Dijkstra recomputation after
 * every update, plus frame shape and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./ramalingam-reps-incremental-sssp";

type WeightedGraph = Record<string, Array<[string, number]>>;

interface IncrementalInput {
    graph: WeightedGraph;
    start: string;
    updates: Array<[string, string, number]>;
}

/** Independent oracle: fresh Dijkstra on the current graph. */
function dijkstra(graph: WeightedGraph, start: string): Record<string, number> {
    const dist = new Map<string, number>(Object.keys(graph).map((v) => [v, Infinity]));
    dist.set(start, 0);
    const done = new Set<string>();
    while (done.size < Object.keys(graph).length) {
        let best: string | null = null;
        let bestValue = Infinity;
        for (const [vertex, value] of dist) {
            if (!done.has(vertex) && value < bestValue) {
                bestValue = value;
                best = vertex;
            }
        }
        if (best === null) {
            break;
        }
        done.add(best);
        for (const [neighbor, weight] of graph[best] ?? []) {
            if (bestValue + weight < (dist.get(neighbor) ?? Infinity)) {
                dist.set(neighbor, bestValue + weight);
            }
        }
    }
    return Object.fromEntries([...dist].filter(([, value]) => Number.isFinite(value)));
}

function cloneGraph(graph: WeightedGraph): WeightedGraph {
    return Object.fromEntries(Object.entries(graph).map(([key, list]) => [key, list.map(([v, w]) => [v, w] as [string, number])]));
}

describe("Ramalingam-Reps Incremental SSSP", () => {
    it("matches a full Dijkstra recomputation after every update", () => {
        const input = mod.defaultInput as IncrementalInput;
        const frames = [...mod.run(input)];
        const starts = frames
            .map((frame, index) => (frame.codeLineNumber === 1 ? index : -1))
            .filter((index) => index >= 0);
        const oracle = cloneGraph(input.graph);
        starts.forEach((startIndex, updateIndex) => {
            const [u, v, w] = input.updates[updateIndex] as [string, string, number];
            const list = oracle[u] ?? [];
            const entry = list.find(([target]) => target === v);
            if (entry) {
                entry[1] = w;
            } else {
                list.push([v, w]);
                oracle[u] = list;
            }
            const end = updateIndex + 1 < starts.length ? (starts[updateIndex + 1] as number) - 1 : frames.length - 2;
            expect(frames[end]?.meta["distances"], `update ${updateIndex + 1}`).toEqual(
                dijkstra(oracle, input.start),
            );
        });
    });

    it("matches the oracle on generated graphs and updates", () => {
        let seed = 5150;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 15; trial += 1) {
            const n = 4 + Math.floor(random() * 4);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const graph: WeightedGraph = {};
            for (const vertex of vertices) {
                graph[vertex] = [];
            }
            for (let i = 0; i < n; i += 1) {
                graph[vertices[i] as string] = vertices
                    .filter((_, j) => j !== i && random() < 0.6)
                    .map((target) => [target, 1 + Math.floor(random() * 9)] as [string, number]);
            }
            const updates: Array<[string, string, number]> = [];
            for (let i = 0; i < 6; i += 1) {
                updates.push([
                    vertices[Math.floor(random() * n)] as string,
                    vertices[Math.floor(random() * n)] as string,
                    1 + Math.floor(random() * 9),
                ]);
            }
            const input: IncrementalInput = { graph, start: vertices[0] as string, updates };
            const frames = [...mod.run(input)];
            const starts = frames
                .map((frame, index) => (frame.codeLineNumber === 1 ? index : -1))
                .filter((index) => index >= 0);
            const oracle = cloneGraph(graph);
            starts.forEach((startIndex, updateIndex) => {
                const [u, v, w] = updates[updateIndex] as [string, string, number];
                const list = oracle[u] ?? [];
                const entry = list.find(([target]) => target === v);
                if (entry) {
                    entry[1] = w;
                } else {
                    list.push([v, w]);
                    oracle[u] = list;
                }
                const end = updateIndex + 1 < starts.length ? (starts[updateIndex + 1] as number) - 1 : frames.length - 2;
                expect(frames[end]?.meta["distances"], `trial ${trial} update ${updateIndex + 1}`).toEqual(
                    dijkstra(oracle, input.start),
                );
            });
        }
    });

    it("emits well-formed frames that use every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const pseudo = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudo.length);
            used.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(pseudo.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
