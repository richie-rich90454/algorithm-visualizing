/**
 * link-cut-tree.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./link-cut-tree";

describe("LinkCutTree", () => {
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

    it("detaches the cut child from its parent", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const child = last.entities.find((entity) => entity.id === "node-4");
        expect(child?.metadata.parentId).toBe("root");
        expect(last.edges.some((edge) => edge.id === "edge-3-4")).toBe(false);
    });
});
