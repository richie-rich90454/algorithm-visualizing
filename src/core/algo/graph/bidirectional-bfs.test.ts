import { describe, expect, it } from "vitest";
import mod from "./bidirectional-bfs";

type Adj = Record<string, string[]>;

function reachable(graph: Adj, start: string, target: string): boolean {
    const seen = new Set<string>([start]);
    const queue = [start];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        if (u === target) return true;
        for (const v of graph[u] ?? []) {
            if (!seen.has(v)) {
                seen.add(v);
                queue.push(v);
            }
        }
    }
    return false;
}

describe("Bidirectional BFS", () => {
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

    it("reports a meeting exactly when the target is reachable", () => {
        const graph: Adj = {
            A: ["B", "C"],
            B: ["A", "D"],
            C: ["A", "E"],
            D: ["B", "E", "F"],
            E: ["C", "D", "F"],
            F: ["D", "E"],
            G: [],
        };
        const cases: Array<[string, string]> = [
            ["A", "F"],
            ["A", "A"],
            ["B", "E"],
            ["A", "G"],
            ["F", "A"],
        ];
        for (const [start, target] of cases) {
            const frames = [...mod.run({ graph, start, target })];
            const last = frames.at(-1)!;
            expect(Boolean(last.meta.met)).toBe(reachable(graph, start, target));
        }
    });
});
