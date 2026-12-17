/**
 * lexicographic-bfs.test.ts – Minimum viable test for Lexicographic BFS.
 */

import { describe, expect, it } from "vitest";
import lexicographicBfs from "./lexicographic-bfs";

/** Independent oracle: binary-label simulation of the LBFS partition refinement. */
function oracleOrder(graph: Record<string, string[]>, start: string): string[] {
    const vertices = Object.keys(graph);
    const labels = new Map(vertices.map((vertex) => [vertex, ""]));
    const remaining = [start, ...vertices.filter((vertex) => vertex !== start)];
    const order: string[] = [];
    while (remaining.length > 0) {
        let best = remaining[0] as string;
        for (const vertex of remaining) {
            if ((labels.get(vertex) as string) > (labels.get(best) as string)) best = vertex;
        }
        order.push(best);
        remaining.splice(remaining.indexOf(best), 1);
        for (const vertex of remaining) {
            labels.set(
                vertex,
                (labels.get(vertex) as string) + ((graph[best] ?? []).includes(vertex) ? "1" : "0"),
            );
        }
    }
    return order;
}

describe("LexicographicBfs", () => {
    it("matches an independent lexicographic-label ordering", () => {
        const input = lexicographicBfs.defaultInput as {
            graph: Record<string, string[]>;
            start: string;
        };
        const order = [...lexicographicBfs.run(lexicographicBfs.defaultInput)]
            .map((frame) => frame.entities.find((entity) => entity.state === "comparing"))
            .filter((entity) => entity !== undefined)
            .map((entity) => entity.label);
        expect(order).toEqual(oracleOrder(input.graph, input.start));
    });

    it("yields at least one frame", () => {
        const generator = lexicographicBfs.run(lexicographicBfs.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = lexicographicBfs.run(lexicographicBfs.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
