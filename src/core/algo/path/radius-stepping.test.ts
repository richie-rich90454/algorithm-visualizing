/**
 * radius-stepping.test.ts – Companion test for Radius Stepping.
 */

import { describe, expect, it } from "vitest";
import mod from "./radius-stepping";

interface RadiusInput {
    graph: Record<string, Array<[string, number]>>;
    start: string;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: textbook Dijkstra with a linear scan. */
function dijkstra(graph: Record<string, Array<[string, number]>>, start: string): Map<string, number> {
    const dist = new Map<string, number>();
    for (const vertex of Object.keys(graph)) dist.set(vertex, Number.POSITIVE_INFINITY);
    dist.set(start, 0);
    const done = new Set<string>();
    for (;;) {
        let best: string | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const [vertex, value] of dist) {
            if (!done.has(vertex) && value < bestDistance) {
                best = vertex;
                bestDistance = value;
            }
        }
        if (best === null) break;
        done.add(best);
        for (const [next, weight] of graph[best] ?? []) {
            const candidate = bestDistance + weight;
            if (candidate < (dist.get(next) ?? Number.POSITIVE_INFINITY)) {
                dist.set(next, candidate);
            }
        }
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

describe("Radius Stepping", () => {
    it("declares complete metadata and education", () => {
        expect(mod.id).toBe("radius-stepping");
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
        const input = mod.defaultInput as RadiusInput;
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

    it("matches the Dijkstra oracle on the default graph", () => {
        const input = mod.defaultInput as RadiusInput;
        const frames = collect(input);
        const last = frames[frames.length - 1];
        expect(last?.meta.distances).toBe(distanceString(input.graph, dijkstra(input.graph, input.start)));
    });

    it("matches the Dijkstra oracle with ties and zero weights", () => {
        const input: RadiusInput = {
            graph: {
                S: [
                    ["A", 1],
                    ["B", 1],
                ],
                A: [["C", 0]],
                B: [["C", 1]],
                C: [],
            },
            start: "S",
        };
        const frames = collect(input);
        const last = frames[frames.length - 1];
        expect(last?.meta.distances).toBe(distanceString(input.graph, dijkstra(input.graph, input.start)));
    });

    it("is deterministic", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
    });
});
