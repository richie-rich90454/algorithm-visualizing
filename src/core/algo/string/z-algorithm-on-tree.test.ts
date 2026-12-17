/**
 * z-algorithm-on-tree.test.ts – Minimum viable test for Z-Algorithm on Tree.
 */

import { describe, expect, it } from "vitest";
import zAlgorithmOnTree from "./z-algorithm-on-tree";

describe("ZAlgorithmOnTree", () => {
    it("yields at least one frame", () => {
        const generator = zAlgorithmOnTree.run(zAlgorithmOnTree.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = zAlgorithmOnTree.run(zAlgorithmOnTree.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports hand-computed Z-values for the default tree", () => {
        // Paths: A=a, B=ab, C=aa, D=abb, E=aba, F=aac, G=abab, H=ababa.
        // Reference is the longest path "ababa"; Z is the shared prefix with it.
        const generator = zAlgorithmOnTree.run(zAlgorithmOnTree.defaultInput);
        let last;
        for (const frame of generator) last = frame;
        expect(last?.meta["z"]).toEqual([1, 2, 1, 2, 3, 1, 4, 5]);
    });
});
