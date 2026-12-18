import { describe, expect, it } from "vitest";
import mod from "./mst-verification-tarjan";
describe("MST Verification (Tarjan)", () => {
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
    it("accepts the MST and rejects a heavier tree, matching an independent oracle", () => {
        const input = mod.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
            tree: number[];
        };
        // Oracle: Kruskal's tree weight is the optimum.
        const parent = new Map(input.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let r = x;
            while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
            return r;
        };
        let optimum = 0;
        for (const [a, b, w] of [...input.edges].sort((x, y) => x[2] - y[2])) {
            const ra = find(a);
            const rb = find(b);
            if (ra !== rb) {
                parent.set(ra, rb);
                optimum += w;
            }
        }
        const valid = [...mod.run(input)];
        const validMeta = valid[valid.length - 1]?.meta;
        expect(validMeta?.valid).toBe(true);
        expect(validMeta?.totalWeight).toBe(optimum);

        // Replace a tree edge with a heavier non-tree edge: must be rejected.
        const worstTree = [...input.tree];
        worstTree[worstTree.length - 1] = 4; // A-D(8) instead of C-D(3)
        const invalid = [...mod.run({ ...input, tree: worstTree })];
        const invalidMeta = invalid[invalid.length - 1]?.meta;
        expect(invalidMeta?.valid).toBe(false);
    });
});
