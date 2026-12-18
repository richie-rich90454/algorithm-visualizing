import { describe, expect, it } from "vitest";
import mod from "./minimax-path-mst";

type Weighted = Record<string, Array<[string, number]>>;

/** Independent oracle: exhaustive minimax over every simple path. */
function bruteMinimax(graph: Weighted, start: string, target: string): number {
    let best = Infinity;
    const walk = (vertex: string, seen: Set<string>, bottleneck: number): void => {
        if (vertex === target) {
            best = Math.min(best, bottleneck);
            return;
        }
        for (const [to, weight] of graph[vertex] ?? []) {
            if (seen.has(to)) continue;
            seen.add(to);
            walk(to, seen, Math.max(bottleneck, weight));
            seen.delete(to);
        }
    };
    walk(start, new Set([start]), 0);
    return best === Infinity ? -1 : best;
}

describe("Minimax Path via MST", () => {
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

    it("matches an exhaustive minimax oracle", () => {
        const input = mod.defaultInput as { graph: Weighted; start: string; target: string };
        const final = [...mod.run(input)].at(-1);
        expect(Number(final?.meta.minimax)).toBe(
            bruteMinimax(input.graph, input.start, input.target),
        );
    });
});
