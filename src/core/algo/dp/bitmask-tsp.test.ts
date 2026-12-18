/**
 * bitmask-tsp.test.ts – Brute-force permutation oracle for the Held-Karp DP.
 */

import { describe, expect, it } from "vitest";
import bitmaskTsp from "./bitmask-tsp";

type Graph = Record<string, Array<[string, number]>>;

function permutations<T>(items: T[]): T[][] {
    if (items.length <= 1) return [items];
    const out: T[][] = [];
    for (let i = 0; i < items.length; i += 1) {
        const rest = [...items.slice(0, i), ...items.slice(i + 1)];
        for (const tail of permutations(rest)) out.push([items[i]!, ...tail]);
    }
    return out;
}

/** Exact TSP optimum by trying every tour order (independent of the DP). */
function bruteForce(graph: Graph, vertices: string[], start: string): number {
    const weight = (a: string, b: string): number => {
        for (const [to, w] of graph[a] ?? []) if (to === b) return w;
        return Infinity;
    };
    const rest = vertices.filter((v) => v !== start);
    let best = Infinity;
    for (const order of permutations(rest)) {
        const tour = [start, ...order, start];
        let cost = 0;
        for (let i = 0; i + 1 < tour.length; i += 1) {
            cost += weight(tour[i]!, tour[i + 1]!);
        }
        best = Math.min(best, cost);
    }
    return best;
}

function bestCost(input: unknown): number {
    const frames = [...bitmaskTsp.run(input)];
    return frames[frames.length - 1]!.meta.bestCost as number;
}

describe("BitmaskTsp", () => {
    it("yields at least one frame", () => {
        const generator = bitmaskTsp.run(bitmaskTsp.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = bitmaskTsp.run(bitmaskTsp.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the minimum over all tours on the default instance", () => {
        const { graph, vertices, start } = bitmaskTsp.defaultInput as {
            graph: Graph;
            vertices: string[];
            start: string;
        };
        expect(bestCost(bitmaskTsp.defaultInput)).toBe(bruteForce(graph, vertices, start));
        expect(bestCost(bitmaskTsp.defaultInput)).toBe(80);
    });

    it("matches brute force on a different 4-city instance", () => {
        const graph: Graph = {
            A: [
                ["B", 3],
                ["C", 9],
                ["D", 7],
            ],
            B: [
                ["A", 3],
                ["C", 4],
                ["D", 2],
            ],
            C: [
                ["A", 9],
                ["B", 4],
                ["D", 1],
            ],
            D: [
                ["A", 7],
                ["B", 2],
                ["C", 1],
            ],
        };
        const input = { graph, vertices: ["A", "B", "C", "D"], start: "C" };
        expect(bestCost(input)).toBe(bruteForce(graph, ["A", "B", "C", "D"], "C"));
    });
});
