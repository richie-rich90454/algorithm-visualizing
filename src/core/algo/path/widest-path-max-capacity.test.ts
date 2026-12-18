import { describe, expect, it } from "vitest";
import mod from "./widest-path-max-capacity";

/** Independent oracle: best bottleneck over all simple paths by DFS. */
function bruteWidest(
    graph: Record<string, Array<[string, number]>>,
    start: string,
    target: string,
): number {
    let best = -1;
    const visit = (u: string, width: number, seen: Set<string>): void => {
        if (u === target) {
            best = Math.max(best, width);
            return;
        }
        for (const [v, capacity] of graph[u] ?? []) {
            if (seen.has(v)) continue;
            seen.add(v);
            visit(v, Math.min(width, capacity), seen);
            seen.delete(v);
        }
    };
    visit(start, Number.POSITIVE_INFINITY, new Set([start]));
    return best;
}

describe("Widest Path (Max Capacity)", () => {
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

    it("matches a brute-force widest path oracle", () => {
        const input = mod.defaultInput as {
            graph: Record<string, Array<[string, number]>>;
            start: string;
            target: string;
        };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        expect(last?.meta.capacity).toBe(bruteWidest(input.graph, input.start, input.target));
    });
});
