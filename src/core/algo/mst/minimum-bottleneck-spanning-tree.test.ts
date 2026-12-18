import { describe, expect, it } from "vitest";
import mod from "./minimum-bottleneck-spanning-tree";
describe("Minimum Bottleneck Spanning Tree", () => {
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
    it("matches the minimum bottleneck over all spanning trees", () => {
        const input = mod.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
        };
        const n = input.vertices.length;
        const m = input.edges.length;
        let optimum = Infinity;
        for (let mask = 0; mask < 1 << m; mask += 1) {
            let bits = 0;
            for (let x = mask; x !== 0; x &= x - 1) bits += 1;
            if (bits !== n - 1) continue;
            const parent = new Map(input.vertices.map((v) => [v, v]));
            const find = (x: string): string => {
                let r = x;
                while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
                return r;
            };
            let acyclic = true;
            let worst = 0;
            for (let i = 0; i < m; i += 1) {
                if ((mask & (1 << i)) === 0) continue;
                const [a, b, w] = input.edges[i] as [string, string, number];
                const ra = find(a);
                const rb = find(b);
                if (ra === rb) {
                    acyclic = false;
                    break;
                }
                parent.set(ra, rb);
                worst = Math.max(worst, w);
            }
            if (acyclic) optimum = Math.min(optimum, worst);
        }
        const last = [...mod.run(input)].at(-1) as { meta: Record<string, unknown> };
        expect(Number(last.meta.bottleneck)).toBe(optimum);
    });
});
