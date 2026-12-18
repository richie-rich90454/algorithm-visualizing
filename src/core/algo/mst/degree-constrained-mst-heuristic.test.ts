import { describe, expect, it } from "vitest";
import mod from "./degree-constrained-mst-heuristic";

type Edge = [string, string, number];

/** Independent oracle: exact minimum degree-bounded spanning tree by enumeration. */
function exactOptimum(vertices: string[], edges: Edge[], bound: number): number {
    let best = Infinity;
    const chosen: number[] = [];
    const consider = (): void => {
        const parent = new Map<string, string>(vertices.map((v) => [v, v]));
        const degree = new Map<string, number>(vertices.map((v) => [v, 0]));
        const find = (x: string): string => {
            let root = x;
            while ((parent.get(root) ?? root) !== root) root = parent.get(root) as string;
            return root;
        };
        let weight = 0;
        for (const index of chosen) {
            const [a, b, w] = edges[index] as Edge;
            if ((degree.get(a) ?? 0) >= bound || (degree.get(b) ?? 0) >= bound) return;
            const ra = find(a);
            const rb = find(b);
            if (ra === rb) return;
            parent.set(ra, rb);
            degree.set(a, (degree.get(a) ?? 0) + 1);
            degree.set(b, (degree.get(b) ?? 0) + 1);
            weight += w;
        }
        if (vertices.every((v) => find(v) === find(vertices[0] as string))) {
            best = Math.min(best, weight);
        }
    };
    const search = (start: number): void => {
        if (chosen.length === vertices.length - 1) {
            consider();
            return;
        }
        for (let index = start; index < edges.length; index += 1) {
            chosen.push(index);
            search(index + 1);
            chosen.pop();
        }
    };
    search(0);
    return best;
}

describe("Degree-Constrained MST Heuristic", () => {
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
    it("matches the exact degree-bounded optimum on the default input", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: Edge[]; bound: number };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1] as { meta: Record<string, unknown> };
        expect(Number(last.meta.weight)).toBe(
            exactOptimum(input.vertices, input.edges, input.bound),
        );
    });
});
