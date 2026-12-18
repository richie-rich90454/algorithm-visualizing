import { describe, expect, it } from "vitest";
import mod from "./gomory-hu-tree";

type Input = { vertices: string[]; edges: Array<[string, string, number]> };

/** Independent oracle: minimum over all cuts separating a pair. */
function pairwiseMinCuts(input: Input): Map<string, number> {
    const vertices = input.vertices.map(String);
    const result = new Map<string, number>();
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            let best = Infinity;
            for (let mask = 0; mask < 1 << vertices.length; mask += 1) {
                if (((mask >> i) & 1) === ((mask >> j) & 1)) continue;
                let cut = 0;
                for (const [u, v, w] of input.edges) {
                    const iu = vertices.indexOf(String(u));
                    const iv = vertices.indexOf(String(v));
                    if (((mask >> iu) & 1) !== ((mask >> iv) & 1)) cut += w;
                }
                best = Math.min(best, cut);
            }
            result.set(`${vertices[i]}|${vertices[j]}`, best);
        }
    }
    return result;
}

describe("Gomory-Hu Tree", () => {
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
    it("encodes every pairwise min cut as a tree path minimum", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const adjacency = new Map<string, Array<[string, number]>>();
        for (const edge of last.edges) {
            const u = String(edge.sourceId).replace("node-", "");
            const v = String(edge.targetId).replace("node-", "");
            const w = Number(edge.label);
            adjacency.set(u, [...(adjacency.get(u) ?? []), [v, w]]);
            adjacency.set(v, [...(adjacency.get(v) ?? []), [u, w]]);
        }
        const pathMin = (from: string, to: string): number => {
            const stack: Array<[string, number]> = [[from, Infinity]];
            const seen = new Set<string>([from]);
            while (stack.length > 0) {
                const [node, best] = stack.pop()!;
                if (node === to) return best;
                for (const [next, weight] of adjacency.get(node) ?? []) {
                    if (seen.has(next)) continue;
                    seen.add(next);
                    stack.push([next, Math.min(best, weight)]);
                }
            }
            return Infinity;
        };
        for (const [pair, cut] of pairwiseMinCuts(input)) {
            const [u, v] = pair.split("|") as [string, string];
            expect(pathMin(u, v)).toBe(cut);
        }
    });
});
