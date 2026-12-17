import { describe, expect, it } from "vitest";
import mod from "./connected-components-union-find";

describe("Connected Components (Union-Find)", () => {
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

    it("matches an independent BFS component count and merge count", () => {
        const referenceComponents = (graph: Record<string, string[]>): number => {
            const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
            const seen = new Set<string>();
            let count = 0;
            for (const start of labels) {
                if (seen.has(start)) continue;
                count += 1;
                const stack = [start];
                seen.add(start);
                while (stack.length > 0) {
                    const u = stack.pop() as string;
                    for (const v of graph[u] ?? []) {
                        if (!seen.has(v)) {
                            seen.add(v);
                            stack.push(v);
                        }
                    }
                }
            }
            return count;
        };
        const graphs: Record<string, string[]>[] = [
            (mod.defaultInput as { graph: Record<string, string[]> }).graph,
            { A: ["B"], B: ["C"], C: ["A"], D: [] },
            { P: ["Q", "R"], Q: ["P"], R: ["P"], S: ["T"], T: ["S"] },
        ];
        for (const graph of graphs) {
            const frames = [...mod.run({ graph })];
            const last = frames[frames.length - 1];
            const meta = last?.meta;
            const vertices = new Set([...Object.keys(graph), ...Object.values(graph).flat()]).size;
            const components = referenceComponents(graph);
            expect(meta?.["components"]).toBe(components);
            expect(meta?.["merges"]).toBe(vertices - components);
            const stateOf = new Map(last?.entities.map((e) => [e.id, e.state]));
            for (const edge of last?.edges ?? []) {
                expect(stateOf.get(edge.sourceId)).toBe(stateOf.get(edge.targetId));
            }
        }
    });
});
