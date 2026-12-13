/**
 * complement-graph-bfs.test.ts – Checks for breadth-first search on the
 * complement graph.
 */

import { describe, expect, it } from "vitest";
import module from "./complement-graph-bfs";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

/** Independent oracle: build the complement explicitly, then run a plain BFS. */
function complementComponent(
    adjacency: Record<string, string[]>,
    start: string,
): Set<string> {
    const vertices = Object.keys(adjacency);
    const neighbors = new Map(vertices.map((v) => [v, new Set(adjacency[v] ?? [])]));
    const seen = new Set<string>([start]);
    const queue = [start];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        for (const v of vertices) {
            if (v === u || seen.has(v) || neighbors.get(u)?.has(v)) {
                continue;
            }
            seen.add(v);
            queue.push(v);
        }
    }
    return seen;
}

describe("ComplementGraphBfs", () => {
    it("reaches exactly the complement component of the start vertex", () => {
        const input = module.defaultInput as {
            graph: Record<string, string[]>;
            start: string;
        };
        const frames = [...module.run(input)];
        const last = frames[frames.length - 1];
        const expected = complementComponent(input.graph, input.start);
        expect(last.meta.reached).toBe(expected.size);
        expect(last.meta.queueSize).toBe(0);
        for (const vertex of Object.keys(input.graph)) {
            const entity = last.entities.find((e) => e.id === `node-${vertex}`);
            expect(entity).toBeDefined();
            expect(entity?.state).toBe(expected.has(vertex) ? "visited" : "unvisited");
        }
    });

    it("emits well-formed graph frames and every pseudocode line", () => {
        const lines = module.pseudocode?.length ?? 0;
        const seenLines = new Set<number>();
        let index = 0;
        for (const frame of module.run(module.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seenLines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
            index += 1;
        }
        expect(index).toBeGreaterThan(0);
        for (let line = 0; line < lines; line += 1) {
            expect(seenLines.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...module.run(module.defaultInput)];
        const second = [...module.run(module.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
