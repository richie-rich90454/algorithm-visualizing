import { describe, expect, it } from "vitest";
import mod from "./goldberg-radzik-shortest-path";

describe("Goldberg–Radzik Shortest Path", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches Bellman-Ford distances from the source", () => {
        const graph = (
            mod.defaultInput as {
                graph: Record<string, Array<[string, number]>>;
            }
        ).graph;
        const vertices = Object.keys(graph);
        const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
        dist.set("A", 0);
        for (let round = 0; round < vertices.length; round += 1) {
            for (const [u, neighbors] of Object.entries(graph)) {
                for (const [v, w] of neighbors) {
                    const candidate = (dist.get(u) as number) + w;
                    if (candidate < (dist.get(v) as number)) dist.set(v, candidate);
                }
            }
        }
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.meta.negativeCycle).toBe(false);
        expect(last.meta.distance).toBe(dist.get(vertices[vertices.length - 1] as string));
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
