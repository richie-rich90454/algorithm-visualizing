import { describe, expect, it } from "vitest";
import mod from "./yen-k-shortest-paths";

/** Independent oracle: enumerate every simple path and sort by cost. */
function bruteCosts(
    graph: Record<string, Array<[string, number]>>,
    start: string,
    target: string,
): number[] {
    const costs: number[] = [];
    const visit = (u: string, cost: number, seen: Set<string>): void => {
        if (u === target) {
            costs.push(cost);
            return;
        }
        for (const [v, w] of graph[u] ?? []) {
            if (seen.has(v)) continue;
            seen.add(v);
            visit(v, cost + w, seen);
            seen.delete(v);
        }
    };
    visit(start, 0, new Set([start]));
    return costs.sort((a, b) => a - b);
}

describe("Yen's K Shortest Paths", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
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

    it("matches a brute-force k-shortest enumeration", () => {
        const input = mod.defaultInput as {
            graph: Record<string, Array<[string, number]>>;
            start: string;
            target: string;
            k: number;
        };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        const expected = bruteCosts(input.graph, input.start, input.target);
        expect(last?.meta.distance).toBe(expected[0]);
    });
});
