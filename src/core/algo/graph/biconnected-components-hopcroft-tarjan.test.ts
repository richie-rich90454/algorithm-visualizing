import { describe, expect, it } from "vitest";
import mod from "./biconnected-components-hopcroft-tarjan";

type Adj = Record<string, string[]>;

function componentCount(graph: Adj, vertices: string[], removed: string | null): number {
    const remaining = vertices.filter((v) => v !== removed);
    const present = new Set(remaining);
    const seen = new Set<string>();
    let count = 0;
    for (const start of remaining) {
        if (seen.has(start)) continue;
        count += 1;
        seen.add(start);
        const queue = [start];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const w of graph[u] ?? []) {
                if (w !== removed && present.has(w) && !seen.has(w)) {
                    seen.add(w);
                    queue.push(w);
                }
            }
        }
    }
    return count;
}

function articulations(graph: Adj): string[] {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
    const base = componentCount(graph, vertices, null);
    return vertices.filter((v) => componentCount(graph, vertices, v) > base).sort();
}

describe("Biconnected Components (Hopcroft–Tarjan)", () => {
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

    it("matches a brute-force articulation-point oracle", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B"], B: ["A"], C: ["D"], D: ["C"] },
        ];
        for (const graph of graphs) {
            const final = [...mod.run({ graph })].at(-1)!;
            const reported = String(final.meta.articulationPoints ?? "")
                .split(",")
                .filter(Boolean)
                .sort();
            expect(reported).toEqual(articulations(graph));
        }
    });
});
