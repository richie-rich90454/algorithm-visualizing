import { describe, expect, it } from "vitest";
import treeSteinerSubtree from "./tree-steiner-subtree";

describe("TreeSteinerSubtree", () => {
    it("yields at least one frame", () => {
        const generator = treeSteinerSubtree.run(treeSteinerSubtree.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeSteinerSubtree.run(treeSteinerSubtree.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("keeps exactly the minimal subtree for terminals inside one branch", () => {
        // Oracle: the subtree spanning D and E is the path D-B-E, not the root A.
        const frames = [
            ...treeSteinerSubtree.run({
                parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "F", H: "C" },
                ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
                terminals: ["D", "E"],
            }),
        ];
        const final = frames[frames.length - 1]!;
        expect((final.meta.steinerNodes as string[]).sort()).toEqual(["B", "D", "E"]);
        expect(final.meta.steinerEdges).toBe(2);
    });
});
