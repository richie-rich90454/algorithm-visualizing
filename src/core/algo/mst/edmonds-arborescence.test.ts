import { describe, expect, it } from "vitest";
import mod from "./edmonds-arborescence";
describe("Edmonds Arborescence", () => {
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
    it("matches an exact arborescence oracle, including a cyclic pick", () => {
        type Case = { root: string; vertices: string[]; edges: [string, string, number][] };
        const oracle = (input: Case): number => {
            const need = input.vertices.length - 1;
            let best = Infinity;
            const chosen: number[] = [];
            const evaluate = (): void => {
                const indegree = new Map<string, number>(input.vertices.map((v) => [v, 0]));
                const adj = new Map<string, string[]>();
                let weight = 0;
                for (const i of chosen) {
                    const [a, b, w] = input.edges[i] as [string, string, number];
                    if (b === input.root) return;
                    indegree.set(b, (indegree.get(b) ?? 0) + 1);
                    adj.set(a, [...(adj.get(a) ?? []), b]);
                    weight += w;
                }
                if (input.vertices.some((v) => v !== input.root && indegree.get(v) !== 1)) return;
                const seen = new Set<string>([input.root]);
                const stack = [input.root];
                while (stack.length > 0) {
                    const u = stack.pop() as string;
                    for (const v of adj.get(u) ?? []) {
                        if (!seen.has(v)) {
                            seen.add(v);
                            stack.push(v);
                        }
                    }
                }
                if (seen.size === input.vertices.length) best = Math.min(best, weight);
            };
            const search = (start: number): void => {
                if (chosen.length === need) {
                    evaluate();
                    return;
                }
                for (let i = start; i < input.edges.length; i += 1) {
                    chosen.push(i);
                    search(i + 1);
                    chosen.pop();
                }
            };
            search(0);
            return best === Infinity ? -1 : best;
        };
        const cases: Case[] = [
            mod.defaultInput as Case,
            {
                root: "0",
                vertices: ["0", "1", "2"],
                edges: [
                    ["0", "1", 10],
                    ["1", "2", 1],
                    ["2", "1", 1],
                ],
            },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const last = frames[frames.length - 1] as { meta: Record<string, unknown> };
            expect(Number(last.meta.weight)).toBe(oracle(input));
        }
    });
});
