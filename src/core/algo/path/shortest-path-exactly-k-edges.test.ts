/**
 * shortest-path-exactly-k-edges.test.ts - Walk-enumeration oracle.
 *
 * The oracle recursively enumerates every walk of exactly k edges and takes
 * the minimum cost, then the module's rebuilt walk is replayed and scored.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./shortest-path-exactly-k-edges";

type WeightedGraph = Record<string, Array<[string, number]>>;
const input = mod.defaultInput as { graph: WeightedGraph; start: string; target: string; k: number };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function oracle(): number {
    let best = Number.POSITIVE_INFINITY;
    const visit = (vertex: string, remaining: number, cost: number): void => {
        if (remaining === 0) {
            if (vertex === input.target) best = Math.min(best, cost);
            return;
        }
        for (const [next, weight] of input.graph[vertex] ?? []) {
            visit(next, remaining - 1, cost + weight);
        }
    };
    visit(input.start, input.k, 0);
    return best;
}

function walkCost(path: string[]): number {
    let cost = 0;
    for (let i = 0; i + 1 < path.length; i += 1) {
        const from = path[i] as string;
        const to = path[i + 1] as string;
        const edge = (input.graph[from] ?? []).find(([next]) => next === to);
        expect(edge).toBeDefined();
        cost += edge?.[1] ?? 0;
    }
    return cost;
}

describe("ShortestPathExactlyKEdges", () => {
    it("matches the walk-enumeration oracle", () => {
        const expected = oracle();
        const final = drain().at(-1) as VisualFrame;
        expect(Number(final.meta.distance)).toBe(expected);
    });

    it("rebuilds a walk with exactly k edges and the reported cost", () => {
        const final = drain().at(-1) as VisualFrame;
        const path = String(final.meta.path).split("->").filter(Boolean);
        expect(path.length).toBe(input.k + 1);
        expect(path[0]).toBe(input.start);
        expect(path.at(-1)).toBe(input.target);
        expect(walkCost(path)).toBe(Number(final.meta.distance));
    });

    it("emits well-formed frames", () => {
        drain().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeDefined();
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            const idSet = new Set(ids);
            for (const edge of frame.edges) {
                expect(idSet.has(edge.sourceId)).toBe(true);
                expect(idSet.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
