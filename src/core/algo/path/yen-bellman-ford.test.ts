/**
 * yen-bellman-ford.test.ts – Companion test for Bellman-Ford with Yen's improvement.
 */

import { describe, expect, it } from "vitest";
import mod from "./yen-bellman-ford";

interface YenInput {
    graph: Record<string, Array<[string, number]>>;
    start: string;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: plain Bellman-Ford over every edge, in arbitrary order. */
function bellmanFord(graph: Record<string, Array<[string, number]>>, start: string): Map<string, number> {
    const vertices = Object.keys(graph);
    const dist = new Map<string, number>();
    for (const vertex of vertices) dist.set(vertex, Number.POSITIVE_INFINITY);
    dist.set(start, 0);
    for (let pass = 0; pass < vertices.length - 1; pass += 1) {
        let changed = false;
        for (const [u, neighbors] of Object.entries(graph)) {
            for (const [v, weight] of neighbors) {
                const candidate = (dist.get(u) ?? Number.POSITIVE_INFINITY) + weight;
                if (candidate < (dist.get(v) ?? Number.POSITIVE_INFINITY)) {
                    dist.set(v, candidate);
                    changed = true;
                }
            }
        }
        if (!changed) break;
    }
    return dist;
}

function distanceString(graph: Record<string, Array<[string, number]>>, distances: Map<string, number>): string {
    return Object.keys(graph)
        .map((vertex) => {
            const value = distances.get(vertex) ?? Number.POSITIVE_INFINITY;
            return `${vertex}:${value === Number.POSITIVE_INFINITY ? "∞" : value}`;
        })
        .join(",");
}

describe("Bellman-Ford with Yen's Improvement", () => {
    it("declares complete metadata and education", () => {
        expect(mod.id).toBe("yen-bellman-ford");
        expect(mod.category).toBe("shortest-path");
        expect(mod.pseudocode?.length).toBeGreaterThanOrEqual(5);
        expect(mod.pseudocode?.length).toBeLessThanOrEqual(12);
        const education = mod.education;
        expect(education?.intuition.length).toBeGreaterThan(0);
        expect(education?.invariants.length).toBeGreaterThan(0);
        expect(education?.correctness.length).toBeGreaterThan(0);
        expect(education?.complexityRationale.length).toBeGreaterThan(0);
        expect(education?.uses.length).toBeGreaterThan(0);
        expect(education?.references.length).toBeGreaterThan(0);
        expect(education?.workedExample.length).toBeGreaterThan(0);
    });

    it("emits well-formed frames that terminate", () => {
        const input = mod.defaultInput as YenInput;
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(Object.keys(input.graph).length);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("matches the Bellman-Ford oracle on the default graph with negative edges", () => {
        const input = mod.defaultInput as YenInput;
        const frames = collect(input);
        const last = frames[frames.length - 1];
        expect(last?.meta.distances).toBe(distanceString(input.graph, bellmanFord(input.graph, input.start)));
    });

    it("matches the oracle on an all-positive graph", () => {
        const input: YenInput = {
            graph: {
                A: [
                    ["B", 7],
                    ["C", 9],
                ],
                B: [
                    ["C", 1],
                    ["D", 4],
                ],
                C: [["D", 2]],
                D: [],
            },
            start: "A",
        };
        const frames = collect(input);
        const last = frames[frames.length - 1];
        expect(last?.meta.distances).toBe(distanceString(input.graph, bellmanFord(input.graph, input.start)));
    });

    it("is deterministic", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
    });
});
