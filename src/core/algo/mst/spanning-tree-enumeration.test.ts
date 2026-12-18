import { describe, expect, it } from "vitest";
import mod from "./spanning-tree-enumeration";
describe("Spanning Tree Enumeration", () => {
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
    it("counts Cayley's trees and reports the MST weight", () => {
        const input = mod.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
        };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1] as { meta: Record<string, unknown> };
        const n = input.vertices.length;
        const cayley = n ** (n - 2);
        expect(Number(last.meta.count)).toBe(cayley);
        const parent = new Map(input.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let r = x;
            while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
            return r;
        };
        let mst = 0;
        for (const [a, b, w] of [...input.edges].sort((x, y) => x[2] - y[2])) {
            const ra = find(a);
            const rb = find(b);
            if (ra !== rb) {
                parent.set(ra, rb);
                mst += w;
            }
        }
        expect(Number(last.meta.totalWeight)).toBe(mst);
    });
});
