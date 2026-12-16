/**
 * boruvka.test.ts – Kruskal reference for the MST weight.
 */

import { describe, expect, it } from "vitest";
import boruvka from "./boruvka";

/** MST total weight via Kruskal with a plain union-find (independent of Boruvka). */
function kruskal(vertices: string[], edges: Array<[string, string, number]>): number {
    const parent = new Map<string, string>(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        while (parent.get(x) !== x) {
            parent.set(x, parent.get(parent.get(x)!)!);
            x = parent.get(x)!;
        }
        return x;
    };
    let total = 0;
    let used = 0;
    for (const [a, b, w] of [...edges].sort((x, y) => x[2] - y[2])) {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            total += w;
            used += 1;
        }
    }
    expect(used).toBe(vertices.length - 1);
    return total;
}

function finalMeta(input: unknown) {
    const frames = [...boruvka.run(input)];
    return frames[frames.length - 1]!.meta;
}

describe("Boruvka", () => {
    it("yields at least one frame", () => {
        const generator = boruvka.run(boruvka.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = boruvka.run(boruvka.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("finds a spanning tree of the same weight as Kruskal", () => {
        const input = boruvka.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
        };
        const meta = finalMeta(input);
        expect(meta.chosen).toBe(input.vertices.length - 1);
        expect(meta.totalWeight).toBe(kruskal(input.vertices, input.edges));
        expect(meta.totalWeight).toBe(13);
    });

    it("agrees with Kruskal on a second weighted graph", () => {
        const vertices = ["A", "B", "C", "D", "E"];
        const edges: Array<[string, string, number]> = [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["D", "E", 4],
            ["E", "A", 5],
            ["A", "C", 6],
            ["B", "D", 7],
        ];
        const meta = finalMeta({ vertices, edges });
        expect(meta.totalWeight).toBe(kruskal(vertices, edges));
    });
});
