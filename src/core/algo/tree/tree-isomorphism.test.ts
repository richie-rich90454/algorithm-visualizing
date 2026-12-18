/**
 * tree-isomorphism.test.ts – Minimum viable test for Tree Isomorphism.
 */

import { describe, expect, it } from "vitest";
import treeIsomorphism from "./tree-isomorphism";

describe("TreeIsomorphism", () => {
    it("yields at least one frame", () => {
        const generator = treeIsomorphism.run(treeIsomorphism.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeIsomorphism.run(treeIsomorphism.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("agrees on an isomorphic pair and a pair that differs in size", () => {
        const input = treeIsomorphism.defaultInput as {
            treeA: { parentMap: Record<string, string | null>; ids: string[] };
            treeB: { parentMap: Record<string, string | null>; ids: string[] };
        };
        expect([...treeIsomorphism.run(input)].at(-1)?.meta["isomorphic"]).toBe(1);
        const bigger = {
            parentMap: { ...input.treeB.parentMap, Q: "R" },
            ids: [...input.treeB.ids, "Q"],
        };
        expect(
            [...treeIsomorphism.run({ treeA: input.treeA, treeB: bigger })].at(-1)?.meta[
                "isomorphic"
            ],
        ).toBe(0);
    });
});
