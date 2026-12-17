import { describe, expect, it } from "vitest";
import mod from "./iterative-deepening-dfs";

function shortestDistance(
    graph: Record<string, string[]>,
    start: string,
    target: string,
): number | null {
    const seen = new Set([start]);
    const queue: Array<[string, number]> = [[start, 0]];
    while (queue.length > 0) {
        const [v, d] = queue.shift() as [string, number];
        if (v === target) return d;
        for (const w of graph[v] ?? []) {
            if (!seen.has(w)) {
                seen.add(w);
                queue.push([w, d + 1]);
            }
        }
    }
    return null;
}

describe("Iterative Deepening DFS", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("reports the BFS shortest-path depth", () => {
        const graphs: Array<Record<string, string[]>> = [
            { A: ["B", "C"], B: ["D"], C: ["E"], D: [], E: [] },
            { A: ["B", "C"], B: ["D", "E"], C: ["E"], D: ["F"], E: ["F"], F: [] },
        ];
        for (const graph of graphs) {
            const frames = [...mod.run({ graph, start: "A", target: "F" })];
            const expected = shortestDistance(graph, "A", "F");
            const last = frames.at(-1);
            if (expected === null) expect(last?.meta.depth).toBeUndefined();
            else expect(last?.meta.depth).toBe(expected);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
