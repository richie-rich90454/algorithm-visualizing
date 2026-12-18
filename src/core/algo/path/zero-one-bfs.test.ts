import { describe, expect, it } from "vitest";
import mod from "./zero-one-bfs";

/** Independent oracle: plain Bellman-Ford ignores the 0/1 structure. */
function bellmanFord(
    graph: Record<string, Array<[string, number]>>,
    start: string,
    target: string,
): number {
    const labels = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((l) => l.map(([v]) => v)),
        ]),
    ];
    const dist = new Map<string, number>(labels.map((v) => [v, Number.POSITIVE_INFINITY]));
    dist.set(start, 0);
    for (let pass = 0; pass < labels.length - 1; pass += 1) {
        let changed = false;
        for (const [u, list] of Object.entries(graph)) {
            for (const [v, w] of list) {
                const candidate = (dist.get(u) ?? Number.POSITIVE_INFINITY) + w;
                if (candidate < (dist.get(v) ?? Number.POSITIVE_INFINITY)) {
                    dist.set(v, candidate);
                    changed = true;
                }
            }
        }
        if (!changed) break;
    }
    return dist.get(target) ?? Number.POSITIVE_INFINITY;
}

describe("0-1 BFS", () => {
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

    it("matches a Bellman-Ford oracle on the default graph", () => {
        const input = mod.defaultInput as {
            graph: Record<string, Array<[string, number]>>;
            start: string;
            target: string;
        };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        expect(last?.meta.distance).toBe(bellmanFord(input.graph, input.start, input.target));
    });
});
