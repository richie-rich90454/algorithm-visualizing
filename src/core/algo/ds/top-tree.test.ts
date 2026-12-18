/**
 * top-tree.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./top-tree";

describe("TopTree", () => {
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

    it("reports the maximum edge weight of the path", () => {
        const weights = (mod.defaultInput as { weights: number[] }).weights;
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.description).toContain(`path maximum is ${Math.max(...weights)}`);
    });
});
