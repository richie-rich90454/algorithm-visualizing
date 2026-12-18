import { describe, expect, it } from "vitest";
import mod from "./minimum-diameter-spanning-tree";
describe("Minimum Diameter Spanning Tree", () => {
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
    it("matches an exhaustive minimum-diameter oracle", () => {
        const input = mod.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
        };
        const n = input.vertices.length;
        const m = input.edges.length;
        const diameter = (chosen: number[]): number => {
            const adj = new Map<string, Array<[string, number]>>(
                input.vertices.map((v) => [v, []]),
            );
            for (const i of chosen) {
                const [a, b, w] = input.edges[i] as [string, string, number];
                adj.get(a)?.push([b, w]);
                adj.get(b)?.push([a, w]);
            }
            let worst = 0;
            for (const source of input.vertices) {
                const dist = new Map<string, number>([[source, 0]]);
                const stack = [source];
                while (stack.length > 0) {
                    const u = stack.pop() as string;
                    for (const [v, w] of adj.get(u) ?? []) {
                        if (!dist.has(v)) {
                            dist.set(v, (dist.get(u) ?? 0) + w);
                            stack.push(v);
                        }
                    }
                }
                if (dist.size !== n) return Infinity;
                for (const value of dist.values()) worst = Math.max(worst, value);
            }
            return worst;
        };
        let optimum = Infinity;
        const chosen: number[] = [];
        const search = (start: number): void => {
            if (chosen.length === n - 1) {
                optimum = Math.min(optimum, diameter(chosen));
                return;
            }
            for (let i = start; i < m; i += 1) {
                chosen.push(i);
                search(i + 1);
                chosen.pop();
            }
        };
        search(0);
        const last = [...mod.run(input)].at(-1) as { meta: Record<string, unknown> };
        expect(Number(last.meta.diameter)).toBe(optimum);
    });
});
