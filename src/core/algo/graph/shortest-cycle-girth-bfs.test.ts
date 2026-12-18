import { describe, expect, it } from "vitest";
import mod from "./shortest-cycle-girth-bfs";

describe("Shortest Cycle / Girth (BFS)", () => {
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

    it("matches an edge-deletion oracle for the girth", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const pairs = new Set<string>();
        for (const [u, vs] of Object.entries(graph)) {
            for (const v of vs) pairs.add([u, v].sort().join("|"));
        }
        const distanceWithout = (a: string, b: string, skip: string): number => {
            const dist = new Map<string, number>([[a, 0]]);
            const queue = [a];
            while (queue.length > 0) {
                const u = queue.shift() as string;
                if (u === b) return dist.get(u) as number;
                for (const v of graph[u] ?? []) {
                    if ([u, v].sort().join("|") === skip || dist.has(v)) continue;
                    dist.set(v, (dist.get(u) as number) + 1);
                    queue.push(v);
                }
            }
            return Number.POSITIVE_INFINITY;
        };
        let girth = Number.POSITIVE_INFINITY;
        for (const key of pairs) {
            const [a, b] = key.split("|") as [string, string];
            girth = Math.min(girth, distanceWithout(a, b, key) + 1);
        }
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.at(-1)?.meta["girth"]).toBe(Number.isFinite(girth) ? girth : -1);
    });
});
