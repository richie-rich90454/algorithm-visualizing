import { describe, expect, it } from "vitest";
import mod from "./dfs-tree-edge-classification";

describe("DFS Tree / Edge Classification", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        let last: { meta: Record<string, unknown> } | undefined;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            last = frame;
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
        // Independent oracle for A->B, B->C, A->C: two tree edges, one forward edge.
        expect(last?.meta.tree).toBe(2);
        expect(last?.meta.forward).toBe(1);
        expect(last?.meta.back).toBe(0);
        expect(last?.meta.cross).toBe(0);
    });
});
