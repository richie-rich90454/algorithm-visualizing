/**
 * blossom.test.ts – Exact maximum-matching oracle by backtracking.
 */

import { describe, expect, it } from "vitest";
import blossom from "./blossom";

/** Exact maximum matching size by trying every matching (small graphs only). */
function maxMatching(vertices: string[], edges: Array<[string, string]>): number {
    const adj = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const [a, b] of edges) {
        adj.get(a)?.push(b);
        adj.get(b)?.push(a);
    }
    const solve = (remaining: Set<string>): number => {
        const first = [...remaining][0];
        if (first === undefined) return 0;
        const without = new Set(remaining);
        without.delete(first);
        let best = solve(without); // leave `first` unmatched
        for (const partner of adj.get(first) ?? []) {
            if (!remaining.has(partner)) continue;
            const next = new Set(without);
            next.delete(partner);
            best = Math.max(best, 1 + solve(next));
        }
        return best;
    };
    return solve(new Set(vertices));
}

function finalMatching(input: unknown): number {
    const frames = [...blossom.run(input)];
    return frames[frames.length - 1]!.meta.matching as number;
}

describe("Blossom", () => {
    it("yields at least one frame", () => {
        const generator = blossom.run(blossom.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = blossom.run(blossom.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the exact maximum on the default graph", () => {
        const input = blossom.defaultInput as {
            vertices: string[];
            edges: Array<[string, string]>;
        };
        expect(finalMatching(input)).toBe(maxMatching(input.vertices, input.edges));
        expect(finalMatching(input)).toBe(3);
    });

    it("matches the exact maximum on an odd-cycle graph", () => {
        const input = {
            vertices: ["A", "B", "C", "D", "E"],
            edges: [
                ["A", "B"],
                ["B", "C"],
                ["C", "A"],
                ["C", "D"],
                ["D", "E"],
            ] as Array<[string, string]>,
        };
        expect(finalMatching(input)).toBe(maxMatching(input.vertices, input.edges));
    });
});
