/**
 * avl-tree.test.ts – Minimum viable test for AVL Tree.
 */

import { describe, expect, it } from "vitest";
import avlTree from "./avl-tree";

describe("AvlTree", () => {
    it("yields at least one frame", () => {
        const generator = avlTree.run(avlTree.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = avlTree.run(avlTree.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("keeps a hand-checked balanced shape", () => {
        const frames = [...avlTree.run({ inserts: [10, 20, 30] })];
        const final = frames.at(-1)!;
        const root = final.entities.find((entity) => entity.metadata.parentId === "root");
        // The classic 10-20-30 case must rotate to 20 as the root.
        expect(root?.value).toBe(20);
        const values = final.entities.map((entity) => Number(entity.value)).sort((a, b) => a - b);
        expect(values).toEqual([10, 20, 30]);
        const defaultFinal = [...avlTree.run(avlTree.defaultInput)].at(-1)!;
        expect(
            defaultFinal.entities.map((entity) => Number(entity.value)).sort((a, b) => a - b),
        ).toEqual([10, 20, 25, 30, 40, 50]);
    });
});
