/**
 * b-tree.test.ts – Minimum viable test for B-Tree.
 */

import { describe, expect, it } from "vitest";
import bTree from "./b-tree";

describe("BTree", () => {
    it("yields at least one frame", () => {
        const generator = bTree.run(bTree.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = bTree.run(bTree.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("stops the in-node scan at the first key that is not smaller", () => {
        const keys = [5, 12, 20];
        const comparisons = (search: number) =>
            [...bTree.run({ keys, search })]
                .map((frame) => frame.description)
                .filter((text) => text.startsWith("Comparing"));
        // 12 matches the second key, so 20 is never compared.
        expect(comparisons(12)).toEqual(["Comparing 12 with key 5.", "Comparing 12 with key 12."]);
        // 7 lies between 5 and 12, so the scan stops after 12 even though 20 exists.
        expect(comparisons(7)).toEqual(["Comparing 7 with key 5.", "Comparing 7 with key 12."]);
        expect(comparisons(20)).toHaveLength(3);
        expect([...bTree.run({ keys, search: 12 })].at(-1)?.meta.found).toBe(true);
        expect([...bTree.run({ keys, search: 7 })].at(-1)?.meta.found).toBe(false);
    });
});
