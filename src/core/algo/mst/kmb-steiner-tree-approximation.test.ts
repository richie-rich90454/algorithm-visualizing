import { describe, expect, it } from "vitest";
import mod from "./kmb-steiner-tree-approximation";
describe("KMB Steiner Tree Approximation", () => {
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
    it("matches the exact Steiner optimum on the default input", () => {
        const input = mod.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
            terminals: string[];
        };
        let optimum = Infinity;
        for (let mask = 0; mask < 1 << input.edges.length; mask += 1) {
            const adjacency = new Map<string, string[]>(input.vertices.map((v) => [v, []]));
            let weight = 0;
            for (let i = 0; i < input.edges.length; i += 1) {
                if ((mask & (1 << i)) === 0) continue;
                const [a, b, w] = input.edges[i] as [string, string, number];
                adjacency.get(a)?.push(b);
                adjacency.get(b)?.push(a);
                weight += w;
            }
            const seen = new Set<string>([input.terminals[0] as string]);
            const stack = [input.terminals[0] as string];
            while (stack.length > 0) {
                const u = stack.pop() as string;
                for (const v of adjacency.get(u) ?? []) {
                    if (!seen.has(v)) {
                        seen.add(v);
                        stack.push(v);
                    }
                }
            }
            if (input.terminals.every((t) => seen.has(t))) optimum = Math.min(optimum, weight);
        }
        const last = [...mod.run(input)].at(-1);
        expect(Number(last?.meta.weight)).toBe(optimum);
    });
});
