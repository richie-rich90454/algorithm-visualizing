import { describe, expect, it } from "vitest";
import treePathCover from "./tree-path-cover";

describe("TreePathCover", () => {
    it("yields at least one frame", () => {
        const generator = treePathCover.run(treePathCover.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treePathCover.run(treePathCover.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports paths that partition the vertices consistently", () => {
        const input = treePathCover.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
        };
        const last = [...treePathCover.run(input)].at(-1)!;
        const paths = last.meta["paths"] as string[];
        const minPaths = last.meta["minPaths"] as number;
        const kept = last.meta["maxKeptEdges"] as number;
        expect(minPaths).toBe(input.ids.length - kept);
        expect(paths.length).toBe(minPaths);
        const flat = paths.flatMap((entry) => entry.split("→"));
        expect(flat.slice().sort()).toEqual(input.ids.slice().sort());
    });
});
