import { describe, expect, it } from "vitest";
import mod from "./transitive-reduction";

describe("Transitive Reduction (DAG)", () => {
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

    it("keeps exactly the edges with no alternative path", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const hasAlternatePath = (u: string, v: string): boolean => {
            const seen = new Set<string>([u]);
            const stack = [u];
            while (stack.length > 0) {
                const x = stack.pop() as string;
                for (const w of graph[x] ?? []) {
                    if (x === u && w === v) continue;
                    if (w === v) return true;
                    if (!seen.has(w)) {
                        seen.add(w);
                        stack.push(w);
                    }
                }
            }
            return false;
        };
        let expected = 0;
        for (const [u, vs] of Object.entries(graph)) {
            for (const v of vs) if (!hasAlternatePath(u, v)) expected += 1;
        }
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.at(-1)?.meta["kept"]).toBe(expected);
    });
});
