/**
 * johnson.test.ts – Frame shape plus an independent Floyd-Warshall oracle.
 */

import { describe, expect, it } from "vitest";
import johnson from "./johnson";

type Weighted = Record<string, Array<[string, number]>>;

/** Independent all-pairs table via Floyd-Warshall. */
function floydWarshall(graph: Weighted, vertices: string[]): Record<string, number> {
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const n = vertices.length;
    const dist = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
    );
    for (const [from, neighbors] of Object.entries(graph)) {
        for (const [to, weight] of neighbors) {
            const u = index.get(from);
            const v = index.get(to);
            if (u !== undefined && v !== undefined) {
                dist[u]![v] = Math.min(dist[u]![v] ?? Infinity, weight);
            }
        }
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const via = (dist[i]![k] ?? Infinity) + (dist[k]![j] ?? Infinity);
                if (via < (dist[i]![j] ?? Infinity)) dist[i]![j] = via;
            }
        }
    }
    const table: Record<string, number> = {};
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            const value = dist[i]![j] ?? Infinity;
            if (value < Infinity) table[`${vertices[i]}→${vertices[j]}`] = value;
        }
    }
    return table;
}

describe("Johnson", () => {
    it("yields at least one frame", () => {
        const generator = johnson.run(johnson.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = johnson.run(johnson.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches an independent Floyd-Warshall distance table", () => {
        const input = johnson.defaultInput as { graph: Weighted; vertices: string[] };
        const final = [...johnson.run(input)].at(-1);
        expect(final?.meta.distances).toEqual(floydWarshall(input.graph, input.vertices));
    });
});
