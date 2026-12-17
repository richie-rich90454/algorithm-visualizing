import { describe, expect, it } from "vitest";
import binaryLiftingMaxEdgeQuery from "./binary-lifting-max-edge-query";

describe("BinaryLiftingMaxEdgeQuery", () => {
    it("yields at least one frame", () => {
        const generator = binaryLiftingMaxEdgeQuery.run(binaryLiftingMaxEdgeQuery.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = binaryLiftingMaxEdgeQuery.run(binaryLiftingMaxEdgeQuery.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches an independent path-maximum oracle", () => {
        const input = binaryLiftingMaxEdgeQuery.defaultInput as {
            nodes: string[];
            edges: Array<[string, string, number]>;
            queries: Array<[string, string]>;
        };
        const adjacency = new Map<string, Array<[string, number]>>(input.nodes.map((v) => [v, []]));
        for (const [u, v, w] of input.edges) {
            adjacency.get(u)!.push([v, w]);
            adjacency.get(v)!.push([u, w]);
        }
        const pathMax = (a: string, b: string): number => {
            const parent = new Map<string, { prev: string; weight: number }>([
                [a, { prev: a, weight: 0 }],
            ]);
            const queue = [a];
            while (queue.length > 0 && !parent.has(b)) {
                const current = queue.shift()!;
                for (const [next, weight] of adjacency.get(current) ?? []) {
                    if (!parent.has(next)) {
                        parent.set(next, { prev: current, weight });
                        queue.push(next);
                    }
                }
            }
            let best = 0;
            let cursor = b;
            while (cursor !== a) {
                const entry = parent.get(cursor);
                if (!entry) break;
                best = Math.max(best, entry.weight);
                cursor = entry.prev;
            }
            return best;
        };
        const last = [...binaryLiftingMaxEdgeQuery.run(input)].at(-1)!;
        expect(last.meta["answers"]).toEqual(input.queries.map(([a, b]) => pathMax(a, b)));
        expect(last.meta["answers"]).toEqual([5, 7]);
    });
});
