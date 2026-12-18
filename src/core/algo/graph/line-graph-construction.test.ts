import { describe, expect, it } from "vitest";
import mod from "./line-graph-construction";

describe("Line Graph Construction", () => {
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

    it("connects exactly the line-graph vertices whose edges share an endpoint", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const pairs = new Set<string>();
        for (const [u, vs] of Object.entries(graph)) {
            for (const v of vs) if (u !== v) pairs.add([u, v].sort().join("|"));
        }
        const edgeList = [...pairs].map((key) => key.split("|") as [string, string]);
        let shared = 0;
        for (let i = 0; i < edgeList.length; i += 1) {
            for (let j = i + 1; j < edgeList.length; j += 1) {
                const [a, b] = edgeList[i] as [string, string];
                const [c, d] = edgeList[j] as [string, string];
                if (a === c || a === d || b === c || b === d) shared += 1;
            }
        }
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames.at(-1)!;
        expect(last.meta["vertices"]).toBe(pairs.size);
        const undirected = new Set(
            last.edges.map((edge) => [edge.sourceId, edge.targetId].sort().join("|")),
        );
        expect(undirected.size).toBe(shared);
    });
});
