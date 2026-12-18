/**
 * binary-tree.test.ts – Minimum viable test for Binary Tree.
 */

import { describe, expect, it } from "vitest";
import binaryTree from "./binary-tree";

describe("BinaryTree", () => {
    it("yields at least one frame", () => {
        const generator = binaryTree.run(binaryTree.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = binaryTree.run(binaryTree.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("emits hand-computed preorder, inorder and postorder sequences", () => {
        const frames = [...binaryTree.run({ values: [8, 3, 10, 1, 6, 9, 14] })];
        const sequence = (order: string): number[] =>
            frames
                .map((frame) =>
                    frame.description.match(new RegExp(`Visited node (\\d+) \\(${order}\\)`)),
                )
                .filter((match): match is RegExpMatchArray => match !== null)
                .map((match) => Number(match[1]));
        expect(sequence("pre-order")).toEqual([8, 3, 1, 6, 10, 9, 14]);
        expect(sequence("in-order")).toEqual([1, 3, 6, 8, 9, 10, 14]);
        expect(sequence("post-order")).toEqual([1, 6, 3, 9, 14, 10, 8]);
    });
});
