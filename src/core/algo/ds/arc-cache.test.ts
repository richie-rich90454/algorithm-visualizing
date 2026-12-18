/**
 * arc-cache.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./arc-cache";

describe("ArcCache", () => {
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

    it("matches a hand-simulated ARC state for the default accesses", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        expect(last.meta.hits).toBe(1);
        expect(last.meta.target).toBe(1);
        const labels = last.entities.map((entity) => entity.label);
        expect(labels).toContain("T1:c");
        expect(labels).toContain("T2:b");
        expect(labels).not.toContain("T1:b");
    });
});
