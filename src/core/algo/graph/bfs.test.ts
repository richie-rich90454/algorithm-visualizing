/**
 * bfs.test.ts – Reachability oracle for breadth-first search.
 */

import { describe, expect, it } from "vitest";
import bfs from "./bfs";

/** Number of vertices reachable from `start` by an ordinary queue-based BFS. */
function reachable(graph: Record<string, string[]>, start: string): number {
    const seen = new Set<string>([start]);
    const queue = [start];
    while (queue.length > 0) {
        const current = queue.shift()!;
        for (const next of graph[current] ?? []) {
            if (!seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }
    return seen.size;
}

function finalVisits(input: unknown): number {
    const frames = [...bfs.run(input)];
    return frames[frames.length - 1]!.meta.visits as number;
}

describe("BFS", () => {
    it("yields at least one frame", () => {
        const generator = bfs.run(bfs.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = bfs.run(bfs.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("visits exactly the reachable vertices", () => {
        const cases = [
            bfs.defaultInput as { graph: Record<string, string[]>; start: string },
            { graph: { A: ["B"], B: ["A"], C: ["D"], D: ["C"] }, start: "A" },
            { graph: { A: [], B: ["A"] }, start: "B" },
            { graph: { A: ["B", "C"], B: ["C"], C: [] }, start: "A" },
        ];
        for (const input of cases) {
            expect(finalVisits(input)).toBe(reachable(input.graph, input.start));
        }
    });
});
