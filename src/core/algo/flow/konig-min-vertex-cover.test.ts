import { describe, expect, it } from "vitest";
import mod from "./konig-min-vertex-cover";

type Input = { left: string[]; right: string[]; edges: Array<[string, string]> };

/** Independent oracle: largest matching by exhaustive recursion. */
function maxMatching(input: Input): number {
    const edges = input.edges;
    const used = new Set<string>();
    const solve = (at: number): number => {
        if (at === edges.length) return 0;
        const [u, v] = edges[at] as [string, string];
        const skip = solve(at + 1);
        if (used.has(u) || used.has(v)) return skip;
        used.add(u);
        used.add(v);
        const take = 1 + solve(at + 1);
        used.delete(u);
        used.delete(v);
        return Math.max(skip, take);
    };
    return solve(0);
}

/** Independent oracle: smallest vertex subset touching every edge. */
function minVertexCover(input: Input): number {
    const vertices = [...input.left, ...input.right];
    let best = Infinity;
    for (let mask = 0; mask < 1 << vertices.length; mask += 1) {
        const chosen = new Set(vertices.filter((_, i) => ((mask >> i) & 1) === 1));
        const covers = input.edges.every(([u, v]) => chosen.has(u) || chosen.has(v));
        if (covers) best = Math.min(best, chosen.size);
    }
    return best;
}

describe("Konig Min Vertex Cover", () => {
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
    it("reports the minimum cover size and the maximum matching size", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            {
                left: ["a", "b", "c"],
                right: ["x", "y"],
                edges: [
                    ["a", "x"],
                    ["a", "y"],
                    ["b", "x"],
                    ["c", "y"],
                ],
            },
            { left: ["a", "b"], right: ["x", "y"], edges: [["a", "x"]] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const meta = frames[frames.length - 1]?.meta as Record<string, number>;
            expect(meta["matching"]).toBe(maxMatching(input));
            expect(meta["size"]).toBe(minVertexCover(input));
        }
    });
});
