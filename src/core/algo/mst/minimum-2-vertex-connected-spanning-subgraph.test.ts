/**
 * minimum-2-vertex-connected-spanning-subgraph.test.ts - Exhaustive oracle,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-2-vertex-connected-spanning-subgraph";

type Edge = [string, string, number];

interface Input {
    vertices: string[];
    edges: Edge[];
}

/** Direct definition: connected after removing any single vertex. */
function isTwoVertexConnected(input: Input, selection: number[]): boolean {
    const n = input.vertices.length;
    const adjacency = input.vertices.map(() => [] as number[]);
    for (const index of selection) {
        const edge = input.edges[index];
        if (!edge) continue;
        const a = input.vertices.indexOf(edge[0]);
        const b = input.vertices.indexOf(edge[1]);
        adjacency[a]?.push(b);
        adjacency[b]?.push(a);
    }
    for (let removed = -1; removed < n; removed += 1) {
        const start = Array.from({ length: n }, (_, index) => index).find((index) => index !== removed);
        if (start === undefined) continue;
        const seen = new Set<number>([start]);
        const queue = [start];
        while (queue.length > 0) {
            const vertex = queue.shift() as number;
            for (const next of adjacency[vertex] ?? []) {
                if (next === removed || seen.has(next)) continue;
                seen.add(next);
                queue.push(next);
            }
        }
        for (let vertex = 0; vertex < n; vertex += 1) {
            if (vertex !== removed && !seen.has(vertex)) return false;
        }
    }
    return true;
}

function bruteForce(input: Input): number {
    let best = Infinity;
    for (let mask = 0; mask < 1 << input.edges.length; mask += 1) {
        const selection: number[] = [];
        for (let index = 0; index < input.edges.length; index += 1) {
            if (mask & (1 << index)) selection.push(index);
        }
        if (!isTwoVertexConnected(input, selection)) continue;
        const cost = selection.reduce((sum, index) => sum + (input.edges[index]?.[2] ?? 0), 0);
        best = Math.min(best, cost);
    }
    return best;
}

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

describe("Minimum 2-Vertex-Connected Spanning Subgraph", () => {
    it("matches the exhaustive oracle on the default input", () => {
        const expected = bruteForce(mod.defaultInput as Input);
        const last = drain().at(-1) as VisualFrame;
        expect(last.meta.best).toBe(expected);
    });

    it("reports a feasible incumbent whenever it reports a cost", () => {
        const input = mod.defaultInput as Input;
        const last = drain().at(-1) as VisualFrame;
        const bestEdges = last.meta.bestEdges as number[];
        expect(isTwoVertexConnected(input, bestEdges)).toBe(true);
    });

    it("finds no solution when the graph is a path", () => {
        const input: Input = {
            vertices: ["A", "B", "C"],
            edges: [
                ["A", "B", 1],
                ["B", "C", 1],
            ],
        };
        const last = drain(input).at(-1) as VisualFrame;
        expect(last.meta.best).toBe("none");
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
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
            expect(ids.size).toBe(frame.entities.length);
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
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
