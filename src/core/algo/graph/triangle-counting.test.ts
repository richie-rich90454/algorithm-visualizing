import { describe, expect, it } from "vitest";
import mod from "./triangle-counting";

describe("Triangle Counting", () => {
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

    it("counts exactly the triangles a brute-force oracle finds", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const vertices = Object.keys(graph);
        const has = (a: string, b: string) => (graph[a] ?? []).includes(b);
        let oracle = 0;
        for (let i = 0; i < vertices.length; i += 1) {
            for (let j = i + 1; j < vertices.length; j += 1) {
                for (let k = j + 1; k < vertices.length; k += 1) {
                    const [a, b, c] = [vertices[i], vertices[j], vertices[k]] as [
                        string,
                        string,
                        string,
                    ];
                    if (has(a, b) && has(b, c) && has(c, a)) oracle += 1;
                }
            }
        }
        const all = [...mod.run(mod.defaultInput)] as Array<{ meta: Record<string, unknown> }>;
        expect(all[all.length - 1]?.meta.triangles).toBe(oracle);
    });
});
