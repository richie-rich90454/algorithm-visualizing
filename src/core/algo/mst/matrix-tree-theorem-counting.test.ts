import { describe, expect, it } from "vitest";
import mod from "./matrix-tree-theorem-counting";
describe("Matrix-Tree Theorem Counting", () => {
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
    it("counts spanning trees of K4 by independent enumeration", () => {
        const vertices = ["A", "B", "C", "D"];
        const edges: Array<[string, string, number]> = [];
        for (let i = 0; i < vertices.length; i += 1) {
            for (let j = i + 1; j < vertices.length; j += 1) {
                edges.push([vertices[i] as string, vertices[j] as string, 1]);
            }
        }
        let expected = 0;
        for (let mask = 0; mask < 1 << edges.length; mask += 1) {
            let bits = 0;
            for (let m = mask; m !== 0; m &= m - 1) bits += 1;
            if (bits !== vertices.length - 1) continue;
            const parent = new Map(vertices.map((v) => [v, v]));
            const find = (x: string): string => {
                let r = x;
                while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
                return r;
            };
            let acyclic = true;
            for (let i = 0; i < edges.length; i += 1) {
                if ((mask & (1 << i)) === 0) continue;
                const [a, b] = edges[i] as [string, string, number];
                const ra = find(a);
                const rb = find(b);
                if (ra === rb) {
                    acyclic = false;
                    break;
                }
                parent.set(ra, rb);
            }
            if (acyclic) expected += 1;
        }
        const last = [...mod.run({ vertices, edges })].at(-1);
        expect(expected).toBe(16);
        expect(Number(last?.meta.count)).toBe(expected);
    });
});
