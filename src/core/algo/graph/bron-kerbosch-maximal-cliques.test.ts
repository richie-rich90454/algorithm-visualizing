import { describe, expect, it } from "vitest";
import mod from "./bron-kerbosch-maximal-cliques";

describe("Maximal Cliques (Bron–Kerbosch)", () => {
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

    it("enumerates exactly the maximal cliques of the graph", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const vertices = [
            ...new Set([...Object.keys(graph), ...Object.values(graph).flat()]),
        ].sort();
        const adjacent = (u: string, v: string): boolean => (graph[u] ?? []).includes(v);
        const expected: string[] = [];
        for (let mask = 1; mask < 1 << vertices.length; mask += 1) {
            const subset = vertices.filter((_v, i) => (mask >> i) & 1);
            if (!subset.every((u, i) => subset.slice(i + 1).every((v) => adjacent(u, v)))) continue;
            const maximal = vertices
                .filter((v) => !subset.includes(v))
                .every((v) => !subset.every((u) => adjacent(v, u)));
            if (maximal) expected.push(subset.join(","));
        }
        const final = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(Number(final.meta.cliques)).toBe(expected.length);
        expect(String(final.meta.maximalCliques).split(";").sort()).toEqual(expected.sort());
    });
});
