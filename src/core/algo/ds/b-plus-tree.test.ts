/**
 * b-plus-tree.test.ts – Minimum viable test for B+ Tree.
 */

import { describe, expect, it } from "vitest";
import bPlusTree from "./b-plus-tree";

describe("BPlusTree", () => {
    it("yields at least one frame", () => {
        const generator = bPlusTree.run(bPlusTree.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = bPlusTree.run(bPlusTree.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("routes to the right leaf, stops early and scans the range", () => {
        const routing = [9];
        const leaves = [3, 5, 9, 12, 18, 21];
        const hit = [...bPlusTree.run({ routing, leaves, search: 18 })];
        expect(hit.at(-1)?.meta.found).toBe(true);
        expect(hit.at(-2)?.meta.range).toEqual([18, 21]);

        const miss = [...bPlusTree.run({ routing, leaves, search: 10 })];
        expect(miss.at(-1)?.meta.found).toBe(false);
        const scanned = miss
            .map((frame) => frame.description)
            .filter((text) => text.startsWith("Scanning"));
        // 10 routes right of 9, so only the first leaf entry 12 is compared and 12 > 10 stops the scan.
        expect(scanned).toHaveLength(1);
        expect(scanned[0]).toContain("comparing 10 with 12");
    });
});
